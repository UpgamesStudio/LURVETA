/**
 * Lurveta Shield — registro de auditoría con evidencia de manipulación (colección `adminlogs`, la que ya lee el dueño
 * en el panel: Auditoría). Aquí se escriben las acciones del panel y los eventos de seguridad de las cuentas
 * (accesos fallidos, cambios de credenciales, cierres de sesión, retiros, pagos rechazados, fraude…).
 *
 * Cada registro lleva un número correlativo `n` (contador atómico) y, con Shield activo, un `sello` HMAC-SHA256 con la
 * clave HMAC de Shield sobre su contenido. Quien pueda escribir en la base pero no tenga la clave no puede alterar un
 * registro sin que se note (sello) ni borrar uno intermedio sin dejar un hueco (n). `verificar()` lo comprueba
 * (scripts/shield/auditoria-verificar.js). Es evidencia de manipulación, no un registro inalterable: quien tenga la
 * base Y la clave puede rehacerlo, y los registros caducan a los 180 días (TTL existente).
 *
 * Nunca se registran contraseñas, códigos, tokens ni datos de cobro: solo quién, qué, cuándo, desde dónde y un
 * detalle corto sin saltos de línea. Si la escritura falla no se bloquea la operación del usuario: queda en el log.
 */
'use strict';
const mongoose = require('mongoose');
// Sin el logger global: este módulo también lo usan scripts y rutas montadas sin la configuración del servidor.

const col = () => mongoose.connection.collection('adminlogs');
const texto = (v, max) => String(v ?? '').replace(/[\r\n\u2028\u2029]/g, '').slice(0, max);
const canon = d => JSON.stringify([d.n, new Date(d.fecha).toISOString(), d.admin, d.rol, d.accion, d.objetivo, d.detalle, d.estado, d.ip]);
const shield = () => { try { return require('./cripto')(); } catch (_) { return null; } };

let indice = false;
/** Escribe un registro numerado y sellado. Nunca lanza. */
async function registrar({ admin = '', rol = '', accion, objetivo = '', detalle = '', estado = 200, ip = '' }) {
    try {
        if (!indice) { indice = true; col().createIndex({ n: 1 }, { unique: true, sparse: true }).catch(() => { indice = false; }); }
        const c = await mongoose.connection.collection('shield_contadores').findOneAndUpdate({ _id: 'auditoria' }, { $inc: { n: 1 } }, { upsert: true, returnDocument: 'after' });
        const d = { admin: texto(admin, 40), rol: texto(rol, 30), accion: texto(accion, 120), objetivo: texto(objetivo, 80), detalle: texto(detalle, 600), estado, ip: texto(ip, 60), fecha: new Date(), n: (c?.value ?? c).n };
        const s = shield();
        if (s?.activo) d.sello = s.lookupIndex('auditoria', canon(d));
        await col().insertOne(d);
    } catch (e) { console.error(`[auditoria] no se pudo registrar «${texto(accion, 60)}»: ${texto(e.message, 200)}`); }
}

/** Evento de seguridad de una cuenta (aparece en el panel como «SEGURIDAD …»). */
const evento = (tipo, usuario, ip, detalle = '', estado = 200) => registrar({ admin: usuario, rol: 'shield', accion: 'SEGURIDAD ' + tipo, detalle, estado, ip });

/**
 * Comprueba los registros numerados: huecos en la numeración y sellos que no corresponden al contenido.
 * Solo lectura. → { total, primero, ultimo, huecos, alterados, sinSello, sinVerificar } (conteos; `detalleHuecos` lista hasta 20).
 */
async function verificar(coleccion = col()) {
    const s = shield();
    const r = { total: 0, primero: null, ultimo: null, huecos: 0, alterados: 0, sinSello: 0, sinVerificar: 0, detalleHuecos: [] };
    let previo = null;
    for await (const d of coleccion.find({ n: { $type: 'number' } }).sort({ n: 1 })) {
        r.total++; r.primero ??= d.n; r.ultimo = d.n;
        if (previo != null && d.n !== previo + 1) { r.huecos += d.n - previo - 1; if (r.detalleHuecos.length < 20) r.detalleHuecos.push([previo + 1, d.n - 1]); }
        previo = d.n;
        if (!d.sello) r.sinSello++;
        else if (!s?.activo) r.sinVerificar++;   // sin las claves de Shield no se puede comprobar el sello
        else if (!s.lookupCandidatos('auditoria', canon(d)).includes(d.sello)) r.alterados++;
    }
    return r;
}

module.exports = { registrar, evento, verificar };
