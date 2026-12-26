/**
 * Números de Lurveta en tiempo real: los usa el panel admin (GET /admin/panel/vivo, cada pocos segundos) y el MCP de
 * solo lectura (modulos/mcpLurveta.js). Una sola fuente para que el panel y Claude vean las mismas cifras.
 *
 * Privacidad: solo cifras agregadas y datos públicos (nombre de usuario, título de una publicación). Nunca correos,
 * IPs, contraseñas, datos de cobro, tokens ni mensajes privados.
 * Consultas ligeras e indexadas; el resultado se guarda 10 s en memoria para que varias pestañas no repitan trabajo.
 */
'use strict';

const mongoose = require('mongoose');
const UC_USD = 0.02;                                    // 1 Lur = US$0,02 (modulos/upcoins.js)
const ALOJADO = 'lurveta:alojado';                      // modulos/descargas.js
const CACHE_MS = 10e3;
let cache = { t: 0, v: null, p: null };

const db = () => mongoose.connection.db;
const col = n => db().collection(n);
const r2 = n => Math.round((n || 0) * 100) / 100;
const diaCo = (t = Date.now()) => new Date(t - 5 * 3600e3).toISOString().slice(0, 10);   // día en hora de Colombia
const inicioDiaCo = (t = Date.now()) => new Date(Date.parse(diaCo(t) + 'T05:00:00Z'));
const suma = async (c, match, campo) => (await col(c).aggregate([{ $match: match }, { $group: { _id: null, n: { $sum: 1 }, v: { $sum: `$${campo}` } } }]).toArray())[0] || { n: 0, v: 0 };
const seguro = async (fn, def) => { try { return await fn(); } catch (_) { return def; } };

/** Resumen completo. `env` permite revisar configuración sin exponer valores. */
async function calcular({ env = process.env, Archivos = null, AutoP = null } = {}) {
    const ahora = Date.now(), hoy = inicioDiaCo(ahora), semana = new Date(ahora - 7 * 86400e3), mes = new Date(ahora - 30 * 86400e3);
    const noVideo = { category: { $ne: 'Video' } };
    const [
        uTotal, uHoy, uSemana, uVerif, uPremium, uAvanzado, uSuspendidos,
        activos5, activos30, visitantesHoy,
        jTotal, jAprob, jRech, jAloj, jVideo, jRevision, jCaidas, jExternas, jHoy, descTotal, descHoy,
        lurs, ventasHoy, ventas30, ventasTipo, retiros, nexaHoy, espacios, comentariosHoy, resenasHoy,
    ] = await Promise.all([
        col('usuarios').estimatedDocumentCount(),
        col('usuarios').countDocuments({ createdAt: { $gte: hoy } }),
        col('usuarios').countDocuments({ createdAt: { $gte: semana } }),
        col('usuarios').countDocuments({ emailVerificado: true }),
        col('usuarios').countDocuments({ planHasta: { $gt: new Date(ahora) } }),
        col('usuarios').countDocuments({ avanzadoHasta: { $gt: new Date(ahora) } }),
        col('usuarios').countDocuments({ suspendido: true }),
        seguro(() => col('metricas_visitantes').countDocuments({ ultima: { $gte: new Date(ahora - 5 * 60e3) } }), 0),
        seguro(() => col('metricas_visitantes').countDocuments({ ultima: { $gte: new Date(ahora - 30 * 60e3) } }), 0),
        seguro(() => col('metricas_visitas').countDocuments({ dia: diaCo(ahora) }), 0),
        col('juegos').estimatedDocumentCount(),
        col('juegos').countDocuments({ status: 'aprobado' }),
        col('juegos').countDocuments({ status: 'rechazado' }),
        col('juegos').countDocuments({ link: ALOJADO }),
        col('juegos').countDocuments({ category: 'Video' }),
        col('juegos').countDocuments({ linkStatus: 'revision', ...noVideo }),
        col('juegos').countDocuments({ linkStatus: 'caido', ...noVideo }),
        col('juegos').countDocuments({ ...noVideo, link: { $nin: [ALOJADO, null, ''] }, 'extraData.nexusProject': { $ne: true } }),
        col('juegos').countDocuments({ createdAt: { $gte: hoy } }),
        seguro(async () => (await col('juegos').aggregate([{ $group: { _id: null, v: { $sum: '$descargasEfectivas' } } }]).toArray())[0]?.v || 0, 0),
        seguro(() => col('descargaips').countDocuments({ fecha: { $gte: hoy } }), 0),
        seguro(async () => (await col('usuarios').aggregate([{ $group: { _id: null, compradas: { $sum: '$monedas' }, ganadasUsd: { $sum: '$saldo' }, retenidasUsd: { $sum: '$saldoRetenido' } } }]).toArray())[0] || {}, {}),
        seguro(() => suma('live_transacciones', { fecha: { $gte: hoy }, metodo: { $in: ['tarjeta_mp', 'paypal'] }, estado: { $ne: 'revertida' } }, 'usd'), { n: 0, v: 0 }),
        seguro(() => suma('live_transacciones', { fecha: { $gte: mes }, metodo: { $in: ['tarjeta_mp', 'paypal'] }, estado: { $ne: 'revertida' } }, 'usd'), { n: 0, v: 0 }),
        seguro(() => col('live_transacciones').aggregate([{ $match: { fecha: { $gte: mes }, metodo: { $in: ['tarjeta_mp', 'paypal'] }, estado: { $ne: 'revertida' } } }, { $group: { _id: '$tipo', n: { $sum: 1 }, usd: { $sum: '$usd' } } }, { $sort: { usd: -1 } }]).toArray(), []),
        seguro(() => suma('pagos', { estado: 'pendiente' }, 'monto'), { n: 0, v: 0 }),
        seguro(async () => (await col('usuarios').aggregate([{ $match: { 'iaUso.dia': diaCo(ahora) } }, { $group: { _id: null, cuentas: { $sum: 1 }, gratis: { $sum: { $ifNull: ['$iaUso.usados', 0] } } } }]).toArray())[0] || {}, {}),
        seguro(() => col('business_workspaces').countDocuments({ estado: 'activo' }), 0),
        seguro(() => col('comentarios').countDocuments({ fecha: { $gte: hoy } }), 0),
        seguro(() => col('resenas').countDocuments({ fecha: { $gte: hoy } }), 0),
    ]);

    const archivos = Archivos ? await seguro(() => Archivos.estadoAdmin(), null) : null;
    const autoprueba = AutoP ? await seguro(() => AutoP.ultimo(mongoose), null) : null;
    const porEstado = archivos?.porEstado || {};
    const alertas = [];
    if (jExternas > 0) alertas.push({ nivel: 'alta', id: 'enlaces-externos', texto: `${jExternas} publicación(es) todavía con enlace externo: Lurveta solo acepta archivos alojados.` });
    if (archivos && !archivos.subidas) alertas.push({ nivel: 'alta', id: 'subidas-apagadas', texto: 'La subida de archivos está apagada: nadie puede publicar descargas.' });
    if (archivos && !archivos.analisis?.activo) alertas.push({ nivel: 'alta', id: 'antivirus', texto: 'El antivirus no está activo: lo subido no se puede publicar.' });
    if (autoprueba && !autoprueba.ok) alertas.push({ nivel: 'alta', id: 'autoprueba', texto: `La autoprueba de la subida falló: ${(autoprueba.pasos || []).filter(p => !p.ok).map(p => p.nombre + (p.error ? ` (${p.error})` : '')).join('; ').slice(0, 220)}` });
    if ((porEstado.cuarentena?.n || 0) > 0) alertas.push({ nivel: 'media', id: 'cuarentena', texto: `${porEstado.cuarentena.n} archivo(s) esperando al antivirus.` });
    if (archivos?.limiteGlobalBytes && archivos.usoGlobalBytes / archivos.limiteGlobalBytes > 0.8) alertas.push({ nivel: 'media', id: 'almacenamiento', texto: `El almacenamiento va al ${Math.round(100 * archivos.usoGlobalBytes / archivos.limiteGlobalBytes)} % del tope global.` });
    const ia = await seguro(() => require('./nexus/topeDia').estado(), null);
    if (ia?.parte >= 0.8) alertas.push({ nivel: ia.lleno ? 'alta' : 'media', id: 'tope-ia', texto: ia.lleno ? `La IA llegó al tope de hoy (US$${r2(ia.tope)}): la conversación con Nexa vuelve a las 12 de la noche, hora de Colombia.` : `La IA va en ${Math.floor(100 * ia.parte)} % del tope de hoy (US$${r2(ia.gastado)} de ${r2(ia.tope)}).` });
    if (retiros.n > 0) alertas.push({ nivel: 'media', id: 'retiros', texto: `${retiros.n} retiro(s) por pagar (US$${r2(retiros.v)}).` });
    for (const [v, t] of [['MERCADOPAGO_WEBHOOK_SECRET', 'Falta MERCADOPAGO_WEBHOOK_SECRET: los avisos de Mercado Pago no se pueden verificar.'], ['ADMIN_JWT_SECRET', 'Falta ADMIN_JWT_SECRET: las sesiones del panel usan el secreto general.']])
        if (!String(env[v] || '').trim()) alertas.push({ nivel: 'media', id: 'config-' + v.toLowerCase(), texto: t });

    return {
        fecha: new Date(ahora), diaColombia: diaCo(ahora),
        usuarios: { total: uTotal, hoy: uHoy, semana: uSemana, emailVerificado: uVerif, premium: uPremium, avanzado: uAvanzado, suspendidos: uSuspendidos, enLinea5min: activos5, enLinea30min: activos30, visitantesHoy },
        publicaciones: { total: jTotal, aprobadas: jAprob, rechazadas: jRech, alojadas: jAloj, videos: jVideo, enAnalisis: jRevision, caidas: jCaidas, conEnlaceExterno: jExternas, hoy: jHoy },
        descargas: { total: descTotal, hoy: descHoy },
        archivos: archivos && {
            subidas: archivos.subidas, descargas: archivos.descargas, antivirus: !!archivos.analisis?.activo,
            usoBytes: archivos.usoGlobalBytes, limiteBytes: archivos.limiteGlobalBytes, maxArchivoBytes: archivos.maxArchivoBytes,
            aprobados: porEstado.aprobado?.n || 0, enAnalisis: porEstado.cuarentena?.n || 0, subiendo: porEstado.subiendo?.n || 0, rechazados: porEstado.rechazado?.n || 0,
            bytesAprobados: porEstado.aprobado?.bytes || 0,
        },
        autoprueba: autoprueba && { ok: autoprueba.ok, fecha: autoprueba.fecha, ms: autoprueba.ms, fallidos: (autoprueba.pasos || []).filter(p => !p.ok).map(p => ({ paso: p.nombre, error: p.error || '' })) },
        lurs: { compradas: Math.round(lurs.compradas || 0), ganadas: Math.round((lurs.ganadasUsd || 0) / UC_USD), retenidas: Math.round((lurs.retenidasUsd || 0) / UC_USD), ganadasUsd: r2(lurs.ganadasUsd), lurUsd: UC_USD },
        ventas: { hoy: { n: ventasHoy.n, usd: r2(ventasHoy.v) }, dias30: { n: ventas30.n, usd: r2(ventas30.v) }, porTipo30: ventasTipo.map(x => ({ tipo: x._id, n: x.n, usd: r2(x.usd) })) },
        retiros: { pendientes: retiros.n, pendientesUsd: r2(retiros.v) },
        nexa: { cuentasHoy: nexaHoy.cuentas || 0, mensajesGratisHoy: nexaHoy.gratis || 0 },
        business: { espaciosActivos: espacios },
        comunidad: { comentariosHoy, resenasHoy },
        alertas,
    };
}

/** Con caché corta: varias pestañas del panel y el MCP comparten la misma lectura. */
async function resumen(deps = {}, { fresco = false } = {}) {
    if (!fresco && cache.v && Date.now() - cache.t < CACHE_MS) return cache.v;
    if (cache.p) return cache.p;
    cache.p = calcular(deps).then(v => { cache = { t: Date.now(), v, p: null }; return v; }, e => { cache.p = null; throw e; });
    return cache.p;
}

// ── Listas públicas para el MCP (sin datos privados) ──
const lim = (n, d = 10, max = 50) => Math.min(max, Math.max(1, parseInt(n, 10) || d));
async function publicacionesRecientes({ limite, categoria } = {}) {
    const f = categoria ? { category: String(categoria).slice(0, 40) } : {};
    const l = await col('juegos').find(f).sort({ createdAt: -1 }).limit(lim(limite)).project({ title: 1, usuario: 1, category: 1, status: 1, linkStatus: 1, link: 1, descargasEfectivas: 1, likesCount: 1, createdAt: 1 }).toArray();
    return l.map(j => ({ id: String(j._id), titulo: j.title, autor: j.usuario, categoria: j.category, estado: j.status, disponibilidad: j.linkStatus, alojada: j.link === ALOJADO, descargas: j.descargasEfectivas || 0, meGusta: j.likesCount || 0, creada: j.createdAt }));
}
async function topPublicaciones({ limite } = {}) {
    const l = await col('juegos').find({ status: 'aprobado' }).sort({ descargasEfectivas: -1 }).limit(lim(limite)).project({ title: 1, usuario: 1, category: 1, descargasEfectivas: 1, likesCount: 1 }).toArray();
    return l.map(j => ({ id: String(j._id), titulo: j.title, autor: j.usuario, categoria: j.category, descargas: j.descargasEfectivas || 0, meGusta: j.likesCount || 0 }));
}
async function topCreadores({ limite } = {}) {
    return (await col('juegos').aggregate([{ $match: { status: 'aprobado' } }, { $group: { _id: '$usuario', publicaciones: { $sum: 1 }, descargas: { $sum: '$descargasEfectivas' } } }, { $sort: { descargas: -1 } }, { $limit: lim(limite) }]).toArray())
        .map(x => ({ usuario: x._id, publicaciones: x.publicaciones, descargas: x.descargas }));
}
async function cuentasRecientes({ limite } = {}) {
    // Solo el nombre público y la fecha: nunca el correo ni otros datos de la cuenta
    const l = await col('usuarios').find({}).sort({ createdAt: -1 }).limit(lim(limite)).project({ usuario: 1, createdAt: 1, emailVerificado: 1 }).toArray();
    return l.map(u => ({ usuario: u.usuario, creada: u.createdAt, emailVerificado: !!u.emailVerificado }));
}
async function serieDiaria({ dias } = {}) {
    const n = lim(dias, 14, 90), desde = new Date(Date.now() - n * 86400e3);
    const porDia = c => [{ $match: { [c]: { $gte: desde } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: `$${c}`, timezone: '-05:00' } }, n: { $sum: 1 } } }, { $sort: { _id: 1 } }];
    const [u, j, v] = await Promise.all([
        col('usuarios').aggregate(porDia('createdAt')).toArray(),
        col('juegos').aggregate(porDia('createdAt')).toArray(),
        seguro(() => col('live_transacciones').aggregate([{ $match: { fecha: { $gte: desde }, metodo: { $in: ['tarjeta_mp', 'paypal'] }, estado: { $ne: 'revertida' } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$fecha', timezone: '-05:00' } }, n: { $sum: 1 }, usd: { $sum: '$usd' } } }, { $sort: { _id: 1 } }]).toArray(), []),
    ]);
    const m = new Map();
    const fila = d => m.get(d) || (m.set(d, { dia: d, cuentas: 0, publicaciones: 0, ventas: 0, ventasUsd: 0 }), m.get(d));
    u.forEach(x => { fila(x._id).cuentas = x.n; }); j.forEach(x => { fila(x._id).publicaciones = x.n; }); v.forEach(x => { const f = fila(x._id); f.ventas = x.n; f.ventasUsd = r2(x.usd); });
    return [...m.values()].sort((a, b) => a.dia.localeCompare(b.dia));
}

module.exports = { resumen, calcular, publicacionesRecientes, topPublicaciones, topCreadores, cuentasRecientes, serieDiaria, diaCo, _limpiar: () => { cache = { t: 0, v: null, p: null }; } };
