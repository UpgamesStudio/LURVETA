/**
 * Archivos alojados (modulos/archivos.js) con MongoDB en memoria (replica set: las reservas son transaccionales) y el
 * doble en memoria del almacenamiento. No hay red ni buckets reales: lo que aquí pasa NO acredita la integración con
 * R2; eso exige la prueba contra el bucket de staging (docs/almacenamiento-r2.md).
 * Autónomo: `node test/archivos.test.js`.
 */
'use strict';
const assert = require('assert');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const GB = 1e9, MIB = 1024 * 1024;
const ENV = { R2_ACCOUNT_ID: 'c', R2_ACCESS_KEY_ID: 'CLAVE-ID-PRUEBA', R2_SECRET_ACCESS_KEY: 'SECRETO-R2-PRUEBA', R2_ENDPOINT: 'https://c.r2.cloudflarestorage.com',
    R2_BUCKET_PRODUCTION: 'p', R2_BUCKET_QUARANTINE: 'q', R2_BUCKET_STAGING: 't',
    STORAGE_UPLOAD_ENABLED: '1', STORAGE_DOWNLOAD_ENABLED: '1', STORAGE_SCAN_ENABLED: '1', STORAGE_SCAN_PROVIDER: 'clamav', CLAMAV_HOST: '127.0.0.1', CLAMAV_PORT: '1', STORAGE_GLOBAL_LIMIT_BYTES: String(100 * GB), STORAGE_MAX_FILE_BYTES: String(5 * GB) };

let n = 0;
const prueba = async (nombre, fn) => { await fn(); n++; console.log('  ✓ ' + nombre); };
const falla = async (p, code, status) => {
    const e = await p.then(() => null, x => x);
    assert.ok(e, `debía fallar con ${code}`);
    assert.strictEqual(e.code, code, `${e.code}: ${e.message}`);
    if (status) assert.strictEqual(e.status, status);
    return e;
};

(async () => {
    const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(m.getUri('archivos'));
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, planHasta: Date }, { strict: false }));
    const Juego = mongoose.model('Juego', new mongoose.Schema({ usuario: String, category: String, title: String }, { strict: false }));
    const B = require('../modulos/business'), E = require('../modulos/businessEquipos'), P = require('../modulos/businessPlanes');
    const A = require('../modulos/almacenamiento'), F = require('../modulos/archivos');
    await Promise.all([B.Workspace, E.Miembro, E.Actividad, P.Plan, P.Suscripcion, F.Archivo, F.Uso].map(M => M.init()));
    await P.asegurarBase(); await F.asegurarUso();

    let alm, env;
    const montar = (extra = {}) => { alm = A.memoria(); env = { ...ENV, ...extra }; F.usar(alm, env); };
    // Antivirus simulado (sin red): `av.siguiente` decide la próxima respuesta; los contenidos los lee de verdad
    const av = { siguiente: null, leidos: [], async version() { return 'ClamAV 1.5.5/28216/prueba'; },
        async escanear(flujo) { let b = 0; for await (const d of flujo) b += d.length; av.leidos.push(b); const r = av.siguiente; if (r instanceof Error) throw r; return r || { resultado: 'limpio' }; } };
    F.usarAnalizador(av);
    montar();

    // Dos espacios aislados; en el primero, un miembro por rol
    const [ana, beto, dev, col, lec] = await Usuario.create(['ana', 'beto', 'dev', 'col', 'lec'].map(usuario => ({ usuario })));
    const wsA = await B.Workspace.create({ duenoId: ana._id, nombre: 'Estudio A', uso: { proyectos: 0, miembros: 3, equipos: 0 } });
    const wsB = await B.Workspace.create({ duenoId: beto._id, nombre: 'Estudio B', uso: { proyectos: 0, miembros: 0, equipos: 0 } });
    await E.Miembro.create([[dev, 'desarrollador'], [col, 'colaborador'], [lec, 'lector']].map(([u, rol]) => ({ workspaceId: wsA._id, usuarioId: u._id, usuario: u.usuario, rol, estado: 'activo', invitadoPor: ana._id })));
    const ctx = (u, w = wsA) => E.contexto(w._id, u);
    const juegoA = await Juego.create({ usuario: 'ana', category: 'Juegos', title: 'Juego de Ana' });
    const juegoB = await Juego.create({ usuario: 'beto', category: 'Juegos', title: 'Juego de Beto' });
    const videoA = await Juego.create({ usuario: 'ana', category: 'Video', title: 'Video de Ana' });
    const uso = async (w = wsA) => (await B.Workspace.findById(w._id).lean()).usoBytes || 0;
    const global = async () => (await F.Uso.findById('global').lean()).bytes;

    /** Hace de navegador: sube todas las partes con su tamaño exacto. */
    const subirTodo = a => { for (let i = 1; i <= a.partes; i++) alm.subir(a.clave, a.subida, i, i < a.partes ? a.parteBytes : a.bytes - a.parteBytes * (a.partes - 1)); };
    const enCuarentena = async (u, datos, w = wsA) => { const a = await F.iniciar(await ctx(u, w), datos); subirTodo(a); return F.completar(await ctx(u, w), a._id); };
    const limpiar = async () => { await F.Archivo.deleteMany({}); await B.Workspace.updateMany({}, { $unset: { usoBytes: 1 } }); await F.Uso.updateOne({ _id: 'global' }, { $set: { bytes: 0 } }); montar(); };

    console.log('Disponibilidad');
    await prueba('apagado o sin tope global aprobado: 503 con motivo y sin reservar nada; listar y cuota siguen funcionando', async () => {
        // Sin antivirus (apagado, otro proveedor o sin host) tampoco: no hay revisión humana que publique nada
        for (const extra of [{ STORAGE_UPLOAD_ENABLED: '' }, { STORAGE_GLOBAL_LIMIT_BYTES: '' }, { R2_BUCKET_STAGING: '' }, { STORAGE_SCAN_ENABLED: '' }, { STORAGE_SCAN_PROVIDER: 'otro' }, { CLAMAV_HOST: '' }]) {
            montar(extra);
            const e = await falla(F.iniciar(await ctx(ana), { nombre: 'a.zip', bytes: 10 }), 'ALMACENAMIENTO_NO_DISPONIBLE', 503);
            assert.ok(/no está disponible/.test(e.message));
            assert.strictEqual(F.disponibilidad().subidas, false);
            const r = await F.resumen(await ctx(ana));
            assert.deepStrictEqual([r.limiteBytes, r.usadoBytes, r.subidas], [2 * GB, 0, false]);
            assert.deepStrictEqual((await F.listar(await ctx(ana))).archivos, []);
        }
        assert.strictEqual(await uso(), 0); assert.strictEqual(await global(), 0);
        montar();
    });

    console.log('Petición de subida');
    await prueba('valida nombre, tamaño, tipo e identificador; nada de eso lo decide el cliente más allá de declararlo', async () => {
        const c = await ctx(ana);
        for (const bytes of [0, -1, 1.5, '10', null, undefined, NaN, Number.MAX_SAFE_INTEGER + 1]) await falla(F.iniciar(c, { nombre: 'a.zip', bytes }), 'TAMANO', 400);
        await falla(F.iniciar(c, { nombre: 'a.zip', bytes: 5 * GB + 1 }), 'TAMANO', 413);
        for (const nombre of ['', '   ', '...', null]) await falla(F.iniciar(c, { nombre, bytes: 10 }), 'NOMBRE', 400);
        await falla(F.iniciar(c, { nombre: 'a.zip', bytes: 10, idem: 'corto' }), 'IDEM', 400);
        await falla(F.iniciar(c, { nombre: 'a.zip', bytes: 10, juegoId: { $ne: null } }), 'PUBLICACION', 400);
        const a = await F.iniciar(c, { nombre: '../../etc/<b>pass"wd\u0000.zip', bytes: 10, tipo: 'text/html; charset=x', workspaceId: wsB._id, clave: 'ws/otro', creadoPor: beto._id, estado: 'aprobado', cuenta: false });
        assert.strictEqual(a.nombre, '_.._etc__b_pass_wd_.zip'); assert.strictEqual(a.tipo, 'application/octet-stream');
        assert.deepStrictEqual([a.workspaceId, String(a.creadoPor), a.estado, a.cuenta], [wsA._id, String(ana._id), 'subiendo', true], 'dueño, estado y cuota salen del servidor');
        assert.ok(new RegExp(`^ws/${wsA._id}/${a._id}/[0-9a-f]{32}$`).test(a.clave), 'la clave la genera el servidor');
        const v = F.vista(a);
        for (const k of ['clave', 'claveFinal', 'subida', 'etag', 'idem', 'workspaceId', 'creadoPor']) assert.ok(!(k in v), `la vista del espacio no expone ${k}`);
        await limpiar();
    });

    console.log('Cuota');
    await prueba('límite exacto del plan (2 GB) sí; un byte más, no — y nada queda reservado tras el rechazo', async () => {
        const c = await ctx(ana);
        const e = await falla(F.iniciar(c, { nombre: 'grande.zip', bytes: 2 * GB + 1 }), 'CUOTA', 409);
        assert.deepStrictEqual([e.limite, e.actual], [2 * GB, 0]);
        assert.strictEqual(await uso(), 0); assert.strictEqual(await global(), 0); assert.strictEqual(await F.Archivo.countDocuments(), 0);
        await F.iniciar(c, { nombre: 'justo.zip', bytes: 2 * GB });
        assert.strictEqual(await uso(), 2 * GB); assert.strictEqual(await global(), 2 * GB);
        await falla(F.iniciar(c, { nombre: 'uno.zip', bytes: 1 }), 'CUOTA', 409);
        assert.strictEqual(await uso(), 2 * GB);
        await limpiar();
    });
    await prueba('reservas simultáneas de varios miembros: nunca se supera la cuota del espacio (compartida, no por miembro)', async () => {
        const quien = [ana, dev, ana];
        const r = await Promise.allSettled(quien.map(async (u, i) => F.iniciar(await ctx(u), { nombre: `c${i}.zip`, bytes: GB })));
        assert.strictEqual(r.filter(x => x.status === 'fulfilled').length, 2, r.map(x => x.reason?.code || 'ok').join());
        assert.strictEqual(r.find(x => x.status === 'rejected').reason.code, 'CUOTA');
        assert.strictEqual(await uso(), 2 * GB); assert.strictEqual(await global(), 2 * GB);
        assert.strictEqual(await F.Archivo.countDocuments({ cuenta: true }), 2);
        assert.strictEqual(await uso(wsB), 0, 'el otro espacio no se entera');
        await limpiar();
    });
    await prueba('reintento con el mismo identificador: misma subida, una sola reserva (también en paralelo)', async () => {
        const c = await ctx(ana), d = { nombre: 'r.zip', bytes: 100 * MIB, idem: 'reintento-0001' };
        const [a, b] = await Promise.all([F.iniciar(c, d), F.iniciar(await ctx(ana), d)]);
        const tercera = await F.iniciar(c, d);
        assert.strictEqual(a._id, b._id); assert.strictEqual(a._id, tercera._id); assert.strictEqual(tercera.subida, (await F.Archivo.findById(a._id).lean()).subida);
        assert.strictEqual(await uso(), 100 * MIB); assert.strictEqual(alm.subidas.size, 1, 'una sola subida multiparte abierta');
        await falla(F.iniciar(c, { ...d, bytes: 5 }), 'IDEM', 409);
        await limpiar();
    });
    await prueba(`máximo ${F.MAX_SIMULTANEAS} subidas abiertas por espacio; al cancelar una se libera el hueco y su cuota`, async () => {
        const c = await ctx(ana), abiertas = [];
        for (let i = 0; i < F.MAX_SIMULTANEAS; i++) abiertas.push(await F.iniciar(c, { nombre: `s${i}.zip`, bytes: 10 }));
        await falla(F.iniciar(await ctx(dev), { nombre: 'otra.zip', bytes: 10 }), 'SUBIDAS_SIMULTANEAS', 429);
        const x = await F.cancelar(await ctx(ana), abiertas[0]._id);
        assert.deepStrictEqual([x.estado, x.cuenta, x.motivoFin], ['expirado', false, 'cancelado']);
        assert.strictEqual(await uso(), 10 * (F.MAX_SIMULTANEAS - 1));
        await F.cancelar(await ctx(ana), abiertas[1]._id);
        await falla(F.cancelar(await ctx(ana), abiertas[1]._id), 'ESTADO', 409);   // cancelar dos veces no libera dos veces
        assert.strictEqual(await uso(), 10 * (F.MAX_SIMULTANEAS - 2));
        await F.iniciar(await ctx(dev), { nombre: 'otra.zip', bytes: 10 });
        await limpiar();
    });
    await prueba('tope global: cuando el alojamiento total está lleno nadie reserva, aunque a su plan le quede sitio', async () => {
        montar({ STORAGE_GLOBAL_LIMIT_BYTES: String(GB + 5) });
        await F.iniciar(await ctx(ana), { nombre: 'a.zip', bytes: GB });
        await falla(F.iniciar(await ctx(beto, wsB), { nombre: 'b.zip', bytes: 6 }), 'ALMACENAMIENTO_NO_DISPONIBLE', 503);
        assert.strictEqual(await uso(wsB), 0, 'la reserva del espacio se deshace con la del tope global');
        await F.iniciar(await ctx(beto, wsB), { nombre: 'b.zip', bytes: 5 });
        assert.strictEqual(await global(), GB + 5);
        await limpiar();
    });
    await prueba('la cuota sale del plan del ESPACIO; el Premium solo cuenta si es del propietario', async () => {
        assert.strictEqual(await F.limiteDe(wsA), 2 * GB);
        await Usuario.updateOne({ _id: dev._id }, { planHasta: new Date(Date.now() + 864e5) });
        montar({ STORAGE_PREMIUM_GB: '10' });
        assert.strictEqual(await F.limiteDe(wsA), 2 * GB, 'el Premium de un miembro no amplía el espacio');
        await Usuario.updateOne({ _id: ana._id }, { planHasta: new Date(Date.now() - 1000) });
        assert.strictEqual(await F.limiteDe(wsA), 2 * GB, 'Premium vencido no cuenta');
        await Usuario.updateOne({ _id: ana._id }, { planHasta: new Date(Date.now() + 864e5) });
        assert.strictEqual(await F.limiteDe(wsA), 10 * GB);
        montar();
        assert.strictEqual(await F.limiteDe(wsA), 10 * GB, 'por defecto el Premium del propietario sube su espacio a 10 GB');
        await Usuario.updateOne({ _id: ana._id }, { avanzadoHasta: new Date(Date.now() + 864e5) }, { strict: false });
        assert.strictEqual(await F.limiteDe(wsA), 20 * GB, 'con Avanzado vigente el propietario sube a 20 GB');
        await Usuario.updateOne({ _id: ana._id }, { avanzadoHasta: new Date(Date.now() - 1000) }, { strict: false });
        assert.strictEqual(await F.limiteDe(wsA), 10 * GB, 'Avanzado vencido vuelve a los 10 GB de Premium');
        {   // La tienda solo anuncia esos GB mientras las subidas funcionan
            const T = require('../rutas/tienda'), gbs = () => T.beneficios().filter(x => /10 GB/.test(x)).length;
            assert.strictEqual(gbs(), F.disponibilidad().subidas ? 1 : 0, 'se anuncia si y solo si las subidas están activas');
            montar({ STORAGE_UPLOAD_ENABLED: '' }); assert.strictEqual(gbs(), 0, 'con las subidas apagadas no se anuncia');
            montar();
        }
        montar({ STORAGE_PREMIUM_GB: '0' });
        assert.strictEqual(await F.limiteDe(wsA), 2 * GB, 'con 0 la ampliación se desactiva');
        // Plan de pago asignado al espacio: 50 GB, no 50 + 2
        await P.Plan.create({ _id: 'estudio', nombre: 'Estudio', estado: 'activo', limites: { almacenamientoGb: 50 } });
        await P.Suscripcion.create({ workspaceId: wsA._id, planId: 'estudio', origen: 'admin', estado: 'activa' });
        assert.strictEqual(await F.limiteDe(wsA), 50 * GB);
        // Bajar de plan con archivos dentro: lo que hay se conserva; solo se bloquean subidas nuevas que no quepan
        const a = await enCuarentena(ana, { nombre: 'tres.zip', bytes: 3 * GB });
        await P.Suscripcion.deleteOne({ workspaceId: wsA._id }); await P.Plan.deleteOne({ _id: 'estudio' });
        assert.strictEqual(await F.limiteDe(wsA), 2 * GB);
        await falla(F.iniciar(await ctx(ana), { nombre: 'mas.zip', bytes: 1 }), 'CUOTA', 409);
        assert.strictEqual((await F.Archivo.findById(a._id).lean()).estado, 'cuarentena', 'bajar de plan no borra nada');
        assert.strictEqual((await F.resumen(await ctx(ana))).usadoBytes, 3 * GB);
        await Usuario.updateMany({}, { $unset: { planHasta: 1 } });
        await limpiar();
    });

    console.log('Subida por partes');
    await prueba('firma solo partes de esa subida y en rango; tamaños esperados por parte; reanudar lista lo ya recibido', async () => {
        const c = await ctx(ana), a = await F.iniciar(c, { nombre: 'p.zip', bytes: 40 * MIB });
        assert.deepStrictEqual([a.partes, a.parteBytes], [3, 16 * MIB]);
        const r = await F.urlsPartes(c, a._id, [1, 3, 3]);
        assert.deepStrictEqual(r.urls.map(u => [u.n, u.bytes]), [[1, 16 * MIB], [3, 8 * MIB]]);
        assert.ok(r.urls.every(u => u.url.includes(a.clave) && u.url.includes(`uploadId=${a.subida}`) && u.url.includes('X-Amz-Expires=300')));
        for (const mal of [[0], [4], [1.5], ['1'], [], null, Array.from({ length: F.MAX_URLS + 1 }, (_, i) => i + 1)]) await falla(F.urlsPartes(c, a._id, mal), 'PARTES', 400);
        alm.subir(a.clave, a.subida, 1, 16 * MIB); alm.subir(a.clave, a.subida, 3, 8 * MIB);
        alm.subir(a.clave, a.subida, 2, 5 * MIB);   // parte a medias (corte de red): no cuenta como recibida
        assert.deepStrictEqual((await F.progreso(c, a._id)).recibidas, [1, 3]);
        const e = await falla(F.completar(c, a._id), 'INCOMPLETA', 409);
        assert.deepStrictEqual(e.faltan, [2]);
        assert.strictEqual((await F.Archivo.findById(a._id).lean()).estado, 'subiendo', 'faltar partes no cancela: se puede seguir');
        alm.subir(a.clave, a.subida, 2, 16 * MIB);
        const fin = await F.completar(c, a._id);
        assert.deepStrictEqual([fin.estado, fin.subida, fin.expira, fin.bytes], ['cuarentena', null, null, 40 * MIB]);
        assert.strictEqual(alm.objetos.cuarentena.get(a.clave).bytes, 40 * MIB); assert.strictEqual(alm.objetos.definitivo.size, 0);
        assert.strictEqual((await F.completar(c, a._id))._id, a._id, 'repetir «completar» tras un corte es inocuo');
        await falla(F.urlsPartes(c, a._id, [1]), 'ESTADO', 409);
        assert.strictEqual(await uso(), 40 * MIB);
        await limpiar();
    });
    await prueba('tamaño falso: subir más de lo reservado aborta, borra y libera; no existe un objeto mayor que su reserva', async () => {
        const c = await ctx(ana);
        for (const trampa of [a => alm.subir(a.clave, a.subida, 1, 20 * MIB), a => { subirTodo(a); alm.subir(a.clave, a.subida, 3, 1); }]) {
            const a = await F.iniciar(c, { nombre: 't.zip', bytes: 20 * MIB });
            trampa(a);
            await falla(F.completar(c, a._id), 'TAMANO', 409);
            const f = await F.Archivo.findById(a._id).lean();
            assert.deepStrictEqual([f.estado, f.cuenta, f.motivoFin], ['expirado', false, 'tamaño']);
            assert.strictEqual(alm.subidas.size, 0); assert.strictEqual(alm.objetos.cuarentena.size, 0);
        }
        assert.strictEqual(await uso(), 0); assert.strictEqual(await global(), 0);
        await limpiar();
    });
    await prueba('fallos del almacenamiento: al abrir se devuelve la reserva; al cerrar se puede reintentar; el detalle no sale al cliente', async () => {
        const c = await ctx(ana);
        alm.fallar.iniciar = 'una';
        const e = await falla(F.iniciar(c, { nombre: 'f.zip', bytes: 10 }), 'ALMACENAMIENTO_FALLO', 502);
        assert.ok(!/simulado/.test(e.message));
        assert.strictEqual(await uso(), 0); assert.strictEqual(await global(), 0);
        const a = await F.iniciar(c, { nombre: 'f.zip', bytes: 10 }); subirTodo(a);
        alm.fallar.cerrar = 'una';
        await falla(F.completar(c, a._id), 'ALMACENAMIENTO_FALLO', 502);
        assert.strictEqual((await F.Archivo.findById(a._id).lean()).estado, 'subiendo');
        assert.strictEqual((await F.completar(c, a._id)).estado, 'cuarentena');
        // Dos «completar» a la vez: uno cierra, el otro encuentra el objeto ya cerrado; ambos devuelven el mismo archivo
        const b = await F.iniciar(c, { nombre: 'g.zip', bytes: 10 }); subirTodo(b);
        const dos = await Promise.all([F.completar(c, b._id), F.completar(await ctx(ana), b._id)]);
        assert.deepStrictEqual(dos.map(x => x.estado), ['cuarentena', 'cuarentena']);
        await limpiar();
    });
    await prueba('subida caducada: no firma ni cierra; el mantenimiento la aborta y libera (idempotente)', async () => {
        const c = await ctx(ana), a = await F.iniciar(c, { nombre: 'v.zip', bytes: 10 * MIB });
        alm.subir(a.clave, a.subida, 1, 10 * MIB);
        await F.Archivo.updateOne({ _id: a._id }, { $set: { expira: new Date(Date.now() - 1000) } });
        await falla(F.urlsPartes(c, a._id, [1]), 'EXPIRADA', 410);
        await falla(F.completar(c, a._id), 'EXPIRADA', 410);
        assert.strictEqual(await uso(), 10 * MIB, 'sigue reservada hasta que el mantenimiento confirma el aborto');
        assert.ok(await F.mantenimiento() >= 1);
        const f = await F.Archivo.findById(a._id).lean();
        assert.deepStrictEqual([f.estado, f.cuenta, f.motivoFin], ['expirado', false, 'plazo']);
        assert.strictEqual(alm.subidas.size, 0); assert.strictEqual(await uso(), 0); assert.strictEqual(await global(), 0);
        await F.mantenimiento(); assert.strictEqual(await uso(), 0);
        // Registro «subiendo» sin subida abierta (corte entre reservar y abrir): inutilizable y también se libera
        const huerfano = await F.Archivo.create({ workspaceId: wsA._id, creadoPor: ana._id, nombre: 'h', bytes: 7, estado: 'subiendo', clave: 'ws/x/h', partes: 1, parteBytes: 7, expira: new Date(Date.now() - 1) });
        await B.Workspace.updateOne({ _id: wsA._id }, { $inc: { usoBytes: 7 } }); await F.Uso.updateOne({ _id: 'global' }, { $inc: { bytes: 7 } });
        await falla(F.urlsPartes(c, huerfano._id, [1]), 'ESTADO', 409);
        await F.mantenimiento();
        assert.strictEqual(await uso(), 0); assert.strictEqual(await global(), 0);
        await limpiar();
    });

    console.log('Permisos y aislamiento');
    await prueba('roles: colaborador ve pero no sube; desarrollador sube pero no elimina; lector no ve', async () => {
        await falla(F.iniciar(await ctx(col), { nombre: 'a.zip', bytes: 10 }), 'SIN_PERMISO', 403);
        await falla(F.listar(await ctx(lec)), 'SIN_PERMISO', 403);
        await falla(F.resumen(await ctx(lec)), 'SIN_PERMISO', 403);
        const a = await enCuarentena(dev, { nombre: 'd.zip', bytes: 10 });
        assert.strictEqual((await F.listar(await ctx(col))).archivos.length, 1);
        await falla(F.eliminar(await ctx(dev), a._id), 'SIN_PERMISO', 403);
        await falla(F.cancelar(await ctx(col), a._id), 'SIN_PERMISO', 403);
        // Rol revocado entre la lectura del contexto y la escritura: el cerco vuelve a leerlo y la reserva no ocurre
        const viejo = await ctx(dev);
        await E.Miembro.updateOne({ workspaceId: wsA._id, usuarioId: dev._id }, { rol: 'lector' });
        await falla(F.iniciar(viejo, { nombre: 'x.zip', bytes: 10 }), 'SIN_PERMISO', 403);
        assert.strictEqual(await uso(), 10);
        await E.Miembro.updateOne({ workspaceId: wsA._id, usuarioId: dev._id }, { rol: 'desarrollador' });
        await limpiar();
    });
    await prueba('entre espacios: el archivo de otro no existe (404) para ver, firmar, cerrar, asignar ni eliminar', async () => {
        const a = await F.iniciar(await ctx(ana), { nombre: 'priv.zip', bytes: 10 });
        const ajeno = await ctx(beto, wsB);
        for (const op of [() => F.progreso(ajeno, a._id), () => F.urlsPartes(ajeno, a._id, [1]), () => F.completar(ajeno, a._id), () => F.cancelar(ajeno, a._id), () => F.asignar(ajeno, a._id, null), () => F.eliminar(ajeno, a._id)])
            await falla(op(), 'NO_ENCONTRADO', 404);
        for (const raro of ['', 'arc_zz', { $ne: '' }, null, 'arc_' + 'a'.repeat(24)]) await falla(F.progreso(await ctx(ana), raro), 'NO_ENCONTRADO', 404);
        await falla(E.contexto(wsA._id, beto), 'NO_ENCONTRADO', 404);
        assert.deepStrictEqual((await F.listar(ajeno)).archivos, []);
        // Publicación de otra cuenta, o un video: no se le puede colgar un archivo
        await falla(F.iniciar(await ctx(ana), { nombre: 'j.zip', bytes: 10, juegoId: String(juegoB._id) }), 'PUBLICACION', 404);
        await falla(F.iniciar(await ctx(ana), { nombre: 'j.zip', bytes: 10, juegoId: String(videoA._id) }), 'PUBLICACION', 400);
        await falla(F.iniciar(await ctx(dev), { nombre: 'j.zip', bytes: 10, juegoId: String(juegoB._id) }), 'PUBLICACION', 404);
        assert.strictEqual(await uso(), 10, 'los rechazos no reservan');
        await limpiar();
    });

    console.log('Cuarentena, revisión y entrega');
    const juego = { _id: juegoA._id, usuario: 'ana' };
    await prueba('en cuarentena no se entrega a nadie; aprobar copia a una clave nueva y solo entonces se descarga', async () => {
        const a = await enCuarentena(ana, { nombre: 'Juego v1.zip', bytes: 30 * MIB, juegoId: String(juegoA._id) });
        assert.strictEqual(await F.descargaDe(juego), null);
        assert.strictEqual(F.vista(a).estado, 'cuarentena');
        const ok = await F.aprobar(a._id, { admin: 'moderadora' });
        assert.deepStrictEqual([ok.estado, ok.vigente, ok.revision.por, ok.revision.metodo], ['aprobado', true, 'moderadora', 'manual']);
        assert.ok(ok.claveFinal && ok.claveFinal !== a.clave, 'el destino definitivo es otra clave: una URL de subida antigua no lo alcanza');
        assert.strictEqual(alm.objetos.definitivo.get(ok.claveFinal).bytes, 30 * MIB);
        assert.strictEqual(alm.objetos.cuarentena.size, 0, 'el original de cuarentena se retira');
        const d = await F.descargaDe(juego);
        assert.ok(d.url.includes(ok.claveFinal) && !d.url.includes(a.clave) && d.url.includes('X-Amz-Expires=300'));
        assert.ok(decodeURIComponent(d.url).includes('attachment; filename="Juego v1.zip"'));
        const v = F.vista(ok);
        assert.ok(/No es un análisis antivirus/.test(v.revision.alcance) && !('por' in v.revision), 'el espacio ve el alcance real de la revisión, no quién la hizo');
        assert.strictEqual((await F.aprobar(a._id, { admin: 'otra' })).revision.por, 'moderadora', 'aprobar dos veces no cambia nada');
        assert.strictEqual(alm.objetos.definitivo.size, 1);
        assert.strictEqual(await uso(), 30 * MIB, 'aprobar no duplica la cuota');
        // No se entrega si: descargas apagadas, espacio suspendido, o el espacio ya no es del autor (transferencia)
        montar({ STORAGE_DOWNLOAD_ENABLED: '' }); assert.strictEqual(await F.descargaDe(juego), null);
        F.usar(alm, ENV);
        await B.Workspace.updateOne({ _id: wsA._id }, { estado: 'suspendido' }); assert.strictEqual(await F.descargaDe(juego), null);
        await B.Workspace.updateOne({ _id: wsA._id }, { estado: 'activo' });
        assert.strictEqual(await F.descargaDe({ _id: juegoA._id, usuario: 'otra-cuenta' }), null);
        assert.strictEqual(await F.descargaDe({ _id: juegoB._id, usuario: 'beto' }), null, 'publicación sin archivo → no hay nada que descargar');
        assert.ok(await F.descargaDe(juego));
    });
    await prueba('versión nueva: la anterior se sigue entregando hasta que la nueva se aprueba; después queda una sola vigente', async () => {
        const v1 = await F.Archivo.findOne({ juegoId: String(juegoA._id), vigente: true }).lean();
        const v2 = await enCuarentena(ana, { nombre: 'Juego v2.zip', bytes: 31 * MIB, juegoId: String(juegoA._id) });
        assert.strictEqual(v2.version, 2);
        assert.ok((await F.descargaDe(juego)).url.includes(v1.claveFinal), 'la v2 en cuarentena no sustituye a la v1');
        const ok = await F.aprobar(v2._id, { admin: 'moderadora' });
        assert.ok((await F.descargaDe(juego)).url.includes(ok.claveFinal));
        assert.strictEqual(await F.Archivo.countDocuments({ juegoId: String(juegoA._id), vigente: true }), 1);
        const vieja = await F.Archivo.findById(v1._id).lean();
        assert.deepStrictEqual([vieja.estado, vieja.vigente, vieja.cuenta], ['aprobado', false, true], 'la versión anterior se conserva (y ocupa cuota) hasta que el espacio la elimine');
        // El espacio puede volver a la v1 reasignándola
        const otra = await F.asignar(await ctx(ana), v1._id, String(juegoA._id));
        assert.strictEqual(otra.vigente, true);
        assert.ok((await F.descargaDe(juego)).url.includes(v1.claveFinal));
        assert.strictEqual(await F.Archivo.countDocuments({ juegoId: String(juegoA._id), vigente: true }), 1);
        await falla(F.asignar(await ctx(ana), v1._id, String(juegoB._id)), 'PUBLICACION', 404);
    });
    await prueba('aprobación simultánea: una gana y no queda ninguna copia huérfana; un objeto cambiado en cuarentena no se aprueba', async () => {
        const a = await enCuarentena(ana, { nombre: 'doble.zip', bytes: 5 * MIB });
        const antes = alm.objetos.definitivo.size;
        const r = await Promise.allSettled([F.aprobar(a._id, { admin: 'uno' }), F.aprobar(a._id, { admin: 'dos' })]);
        assert.ok(r.every(x => x.status === 'fulfilled'), r.map(x => x.reason?.code).join());
        assert.strictEqual(r[0].value.claveFinal, r[1].value.claveFinal);
        assert.strictEqual(alm.objetos.definitivo.size, antes + 1);
        const b = await enCuarentena(ana, { nombre: 'cambiado.zip', bytes: 5 * MIB });
        alm.objetos.cuarentena.set(b.clave, { bytes: 5 * MIB, etag: '"otro"', tipo: '' });
        await falla(F.aprobar(b._id, { admin: 'uno' }), 'OBJETO', 409);
        alm.objetos.cuarentena.set(b.clave, { bytes: 9, etag: b.etag, tipo: '' });
        await falla(F.aprobar(b._id, { admin: 'uno' }), 'OBJETO', 409);
        assert.strictEqual((await F.Archivo.findById(b._id).lean()).estado, 'cuarentena');
        assert.strictEqual(alm.objetos.definitivo.size, antes + 1, 'un intento fallido no deja nada en el destino definitivo');
        await falla(F.aprobar('arc_' + 'f'.repeat(24), { admin: 'uno' }), 'NO_ENCONTRADO', 404);
        const sub = await F.iniciar(await ctx(ana), { nombre: 'abierta.zip', bytes: 5 });
        await falla(F.aprobar(sub._id, { admin: 'uno' }), 'ESTADO', 409);
        // Quien revisa descarga de cuarentena (antes de aprobar) o del destino definitivo (para retirar tras una denuncia)
        assert.ok((await F.muestraAdmin(b._id)).url.startsWith('https://r2.prueba/cuarentena/' + b.clave));
        assert.ok((await F.muestraAdmin(r[0].value._id)).url.startsWith('https://r2.prueba/archivos/' + r[0].value.claveFinal));
        await falla(F.muestraAdmin(sub._id), 'ESTADO', 409);
        await falla(F.muestraAdmin('arc_' + 'f'.repeat(24)), 'NO_ENCONTRADO', 404);
    });
    await prueba('rechazar exige motivo, lo ve el espacio, borra el objeto y libera; retirar un aprobado corta la entrega', async () => {
        const a = await enCuarentena(ana, { nombre: 'malo.zip', bytes: 4 * MIB });
        const u0 = await uso();
        await falla(F.rechazar(a._id, { admin: 'mod', motivo: '   ' }), 'MOTIVO', 400);
        const r = await F.rechazar(a._id, { admin: 'mod', motivo: 'Contiene <script>un instalador</script> no declarado' });
        assert.deepStrictEqual([r.estado, r.cuenta, r.vigente], ['rechazado', false, false]);
        assert.ok(!/[<>]/.test(F.vista(r).motivo) && /instalador/.test(F.vista(r).motivo));
        assert.ok(!alm.objetos.cuarentena.has(a.clave)); assert.strictEqual(await uso(), u0 - 4 * MIB);
        assert.strictEqual((await F.rechazar(a._id, { admin: 'mod', motivo: 'otra vez' })).revision.motivo, r.revision.motivo, 'rechazar dos veces no libera dos veces');
        assert.strictEqual(await uso(), u0 - 4 * MIB);
        // Retirada de un archivo ya aprobado (denuncia, malware): deja de entregarse en el acto
        const vig = await F.Archivo.findOne({ juegoId: String(juegoA._id), vigente: true }).lean();
        await F.rechazar(vig._id, { admin: 'mod', motivo: 'Denuncia confirmada' });
        assert.strictEqual(await F.descargaDe(juego), null);
        assert.ok(!alm.objetos.definitivo.has(vig.claveFinal));
        // Si R2 falla al borrar, el rechazo queda hecho (no se entrega) y la cuota se libera cuando el borrado se confirma
        const b = await enCuarentena(ana, { nombre: 'luego.zip', bytes: 3 * MIB }), u1 = await uso();
        alm.fallar.borrar = 'una';
        assert.strictEqual((await F.rechazar(b._id, { admin: 'mod', motivo: 'x' })).estado, 'rechazado');
        assert.strictEqual(await uso(), u1, 'sin borrado confirmado no se libera');
        await F.mantenimiento();
        assert.strictEqual(await uso(), u1 - 3 * MIB);
        await limpiar();
    });

    console.log('Eliminación y reconciliación');
    await prueba('eliminar: deja de entregarse al instante; si el borrado se interrumpe, la cuota no se libera hasta terminarlo', async () => {
        const a = await F.aprobar((await enCuarentena(ana, { nombre: 'e.zip', bytes: 8 * MIB, juegoId: String(juegoA._id) }))._id, { admin: 'mod' });
        assert.ok(await F.descargaDe(juego));
        alm.fallar.borrar = 'una';
        await F.eliminar(await ctx(ana), a._id);
        assert.strictEqual(await F.descargaDe(juego), null, 'marcado para eliminar ya no se entrega');
        let f = await F.Archivo.findById(a._id).lean();
        assert.deepStrictEqual([f.estado, f.cuenta], ['eliminando', true]);
        assert.strictEqual(await uso(), 8 * MIB);
        await falla(F.asignar(await ctx(ana), a._id, null), 'ESTADO', 409);
        await F.mantenimiento();
        f = await F.Archivo.findById(a._id).lean();
        assert.deepStrictEqual([f.estado, f.cuenta, f.vigente], ['eliminado', false, false]);
        assert.strictEqual(alm.objetos.definitivo.size, 0); assert.strictEqual(await uso(), 0); assert.strictEqual(await global(), 0);
        await falla(F.progreso(await ctx(ana), a._id), 'NO_ENCONTRADO', 404);
        assert.deepStrictEqual((await F.listar(await ctx(ana))).archivos, []);
        const s = await F.iniciar(await ctx(ana), { nombre: 's.zip', bytes: 5 });
        await falla(F.eliminar(await ctx(ana), s._id), 'ESTADO', 409);
        await limpiar();
    });
    await prueba('contadores desviados se corrigen con lo real, sin tocar reservas recientes; segunda pasada sin cambios', async () => {
        const a = await enCuarentena(ana, { nombre: 'r.zip', bytes: 6 * MIB });
        await B.Workspace.updateOne({ _id: wsA._id }, { $set: { usoBytes: 999 } });
        await B.Workspace.updateOne({ _id: wsB._id }, { $set: { usoBytes: 50 } });
        await F.Uso.updateOne({ _id: 'global' }, { $set: { bytes: 1 } });
        await F.mantenimiento();
        assert.strictEqual(await uso(), 999, 'con actividad reciente no se recalcula (podría ser una reserva en curso)');
        await F.Archivo.updateOne({ _id: a._id }, { $set: { updatedAt: new Date(Date.now() - 3600e3) } }, { timestamps: false });
        assert.ok(await F.mantenimiento() >= 3);
        assert.deepStrictEqual([await uso(), await uso(wsB), await global()], [6 * MIB, 0, 6 * MIB]);
        assert.strictEqual(await F.mantenimiento(), 0);
        await limpiar();
    });
    await prueba('eliminar el espacio: sus archivos dejan de entregarse, se borran de R2 y se libera el tope global', async () => {
        const cat = await Usuario.create({ usuario: 'cat' });
        const jc = await Juego.create({ usuario: 'cat', category: 'Juegos', title: 'x' });
        const wc = await B.Workspace.create({ duenoId: cat._id, nombre: 'Temporal', uso: { proyectos: 0, miembros: 0, equipos: 0 } });
        const ap = await F.aprobar((await enCuarentena(cat, { nombre: 'a.zip', bytes: 2 * MIB, juegoId: String(jc._id) }, wc))._id, { admin: 'mod' });
        await enCuarentena(cat, { nombre: 'b.zip', bytes: 3 * MIB }, wc);
        const abierta = await F.iniciar(await ctx(cat, wc), { nombre: 'c.zip', bytes: 4 * MIB });
        assert.strictEqual(await global(), 9 * MIB);
        await B.eliminarWorkspace(await B.Workspace.findById(wc._id).lean());
        assert.strictEqual(await F.descargaDe({ _id: jc._id, usuario: 'cat' }), null);
        assert.strictEqual(await F.Archivo.countDocuments({ workspaceId: wc._id, estado: 'eliminando' }), 3);
        await falla(F.aprobar((await F.Archivo.findOne({ workspaceId: wc._id, nombre: 'b.zip' }).lean())._id, { admin: 'mod' }), 'ESTADO', 409);
        await F.mantenimiento();
        assert.strictEqual(await F.Archivo.countDocuments({ workspaceId: wc._id, estado: 'eliminado', cuenta: false }), 3);
        assert.ok(!alm.objetos.definitivo.has(ap.claveFinal)); assert.strictEqual(alm.objetos.cuarentena.size, 0); assert.ok(!alm.subidas.has(abierta.subida));
        assert.strictEqual(await global(), 0);
        await limpiar();
    });
    await prueba('panel admin: cola de cuarentena con su espacio y estado del servicio, sin claves ni secretos', async () => {
        const a = await enCuarentena(ana, { nombre: 'cola.zip', bytes: MIB });
        const l = await F.listarAdmin({});
        assert.deepStrictEqual(l.archivos.map(x => [x.id, x.espacio, x.estado, x.workspaceId]), [[a._id, 'Estudio A', 'cuarentena', wsA._id]]);
        const e = await F.estadoAdmin(), plano = JSON.stringify({ l, e });
        assert.deepStrictEqual([e.configurado, e.entorno, e.subidas, e.descargas, e.limiteGlobalBytes, e.usoGlobalBytes, e.porEstado.cuarentena], [true, 'staging', true, true, 100 * GB, MIB, { n: 1, bytes: MIB }]);
        assert.deepStrictEqual([e.analisis.activo, e.analisis.proveedor, e.analisis.host], [true, 'clamav', '127.0.0.1'], 'el panel dice qué antivirus analiza');
        for (const secreto of [a.clave, ENV.R2_SECRET_ACCESS_KEY, ENV.R2_ACCESS_KEY_ID, 'r2.cloudflarestorage']) assert.ok(!plano.includes(secreto), `el panel no expone ${secreto}`);
        await limpiar();
    });

    console.log('Antivirus automático (F3)');
    const est = async id => (await F.Archivo.findById(id).lean());
    await prueba('sin detecciones: se publica solo, con el motor y las firmas registrados; el antivirus lee el objeto entero', async () => {
        const a = await enCuarentena(ana, { nombre: 'ok.zip', bytes: 3 * MIB, juegoId: String(juegoA._id) });
        alm.contenidos.set(a.clave, Buffer.alloc(3 * MIB, 7));
        av.siguiente = null; av.leidos = [];
        assert.strictEqual(await F.analizar(a._id), 'aprobado');
        const x = await est(a._id);
        assert.deepStrictEqual([x.estado, x.vigente, x.revision.metodo, x.revision.por, x.revision.motor], ['aprobado', true, 'antivirus', 'antivirus', 'ClamAV 1.5.5/28216/prueba']);
        assert.deepStrictEqual(av.leidos, [3 * MIB]);
        assert.ok(alm.objetos.definitivo.has(x.claveFinal) && !alm.objetos.cuarentena.has(a.clave), 'pasa al destino definitivo');
        assert.match(F.vista(x).revision.alcance, /ClamAV sin detecciones\. Ningún antivirus garantiza/);
        assert.strictEqual(await F.analizar(a._id), null, 'analizar dos veces no hace nada');
        await limpiar();
    });
    await prueba('detección o error de análisis: se rechaza, se borra y se libera la cuota; el motivo dice qué pasó', async () => {
        for (const [r, texto] of [[{ resultado: 'infectado', firma: 'Eicar-Test-Signature' }, /detectó «Eicar-Test-Signature»/], [{ resultado: 'error', detalle: 'INSTREAM size limit exceeded' }, /no pudo analizar el archivo \(INSTREAM size limit exceeded\)/], [{ resultado: 'infectado', firma: 'Heuristics.Encrypted.Zip' }, /está cifrado o con contraseña: «Heuristics\.Encrypted\.Zip»\)\. Súbelo sin contraseña/]]) {
            const a = await enCuarentena(ana, { nombre: 'malo.zip', bytes: MIB });
            av.siguiente = r;
            assert.strictEqual(await F.analizar(a._id), 'rechazado');
            const x = await est(a._id);
            assert.deepStrictEqual([x.estado, x.vigente, x.cuenta, x.revision.metodo], ['rechazado', false, false, 'antivirus']);
            assert.match(x.revision.motivo, texto);
            assert.ok(!alm.objetos.cuarentena.has(a.clave) && !alm.objetos.definitivo.size, 'no queda nada publicado ni en cuarentena');
            assert.strictEqual(await uso(), 0);
            await limpiar();
        }
    });
    await prueba('antivirus caído: se queda en cuarentena y se reintenta con espera; al agotar los intentos se rechaza', async () => {
        const a = await enCuarentena(ana, { nombre: 'espera.zip', bytes: MIB });
        av.siguiente = Object.assign(new Error('clamd: ECONNREFUSED'), { code: 'CLAMAV_RED' });
        let t = Date.now();
        assert.strictEqual(await F.analizar(a._id, new Date(t)), 'reintentar');
        let x = await est(a._id);
        assert.deepStrictEqual([x.estado, x.analisis.intentos, x.analisis.error], ['cuarentena', 1, 'CLAMAV_RED']);
        assert.strictEqual(await F.analizar(a._id, new Date(t + 1000)), null, 'durante la espera no se reintenta');
        assert.strictEqual(await F.analizarPendientes({ ahora: new Date(t + 1000) }), 0);
        for (let i = 2; i < F.ANALISIS_INTENTOS; i++) { t += 3700e3; assert.strictEqual(await F.analizar(a._id, new Date(t)), 'reintentar'); }
        t += 3700e3;
        assert.strictEqual(await F.analizar(a._id, new Date(t)), 'rechazado');
        x = await est(a._id);
        assert.match(x.revision.motivo, /no se pudo analizar el archivo tras varios intentos/);
        // Si vuelve a funcionar antes de agotar los intentos, se publica con normalidad
        const b = await enCuarentena(ana, { nombre: 'vuelve.zip', bytes: MIB });
        assert.strictEqual(await F.analizar(b._id), 'reintentar');
        av.siguiente = null;
        assert.strictEqual(await F.analizarPendientes({ ahora: new Date(Date.now() + 3600e3) }), 1);
        assert.strictEqual((await est(b._id)).estado, 'aprobado');
        await limpiar();
    });
    await prueba('el objeto cambió tras verificarlo (ETag): no se publica', async () => {
        const a = await enCuarentena(ana, { nombre: 'cambia.zip', bytes: MIB });
        alm.objetos.cuarentena.get(a.clave).etag = '"otro"';
        av.siguiente = null;
        assert.strictEqual(await F.analizar(a._id), 'reintentar', 'la lectura condicionada al ETag falla: no se analiza otro contenido');
        assert.strictEqual((await est(a._id)).estado, 'cuarentena');
        assert.ok(!alm.objetos.definitivo.size);
        await limpiar();
    });
    await prueba('con el antivirus apagado no se analiza ni se publica nada: lo que espera en cuarentena sigue ahí', async () => {
        const a = await enCuarentena(ana, { nombre: 'quieto.zip', bytes: MIB });
        F.usarAnalizador(null); montar({ STORAGE_SCAN_ENABLED: '' });
        assert.strictEqual(await F.analizar(a._id), null);
        assert.strictEqual(await F.analizarPendientes(), 0);
        assert.strictEqual((await est(a._id)).estado, 'cuarentena');
        F.usarAnalizador(av);
        await limpiar();
    });

    console.log(`\narchivos: ${n} pruebas OK`);
    await mongoose.disconnect(); await m.stop();
})().catch(e => { console.error(e); process.exit(1); });
