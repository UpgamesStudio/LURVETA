/**
 * Métodos de cobro de los creadores: dónde reciben sus retiros.
 *
 * - PayPal (automático si los Payouts están activos) · Mercado Pago (transferencia manual del admin).
 * - Pagar "a una tarjeta" no es posible: ni Mercado Pago ni PayPal permiten enviar
 *   dinero a un número de tarjeta, y guardar números de tarjeta exige PCI DSS. Las
 *   tarjetas débito están atadas a una cuenta: se pide PayPal o Mercado Pago.
 * - Los datos (cuenta, documento, celular) se guardan CIFRADOS (AES-256-GCM); al
 *   usuario solo se le muestran enmascarados y el admin los ve al pagar (auditado).
 * - Cambiar el método exige la contraseña, avisa por email y deja los retiros en
 *   espera 48 h: si alguien roba la cuenta no puede desviar el dinero al instante.
 */
'use strict';

const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const ESPERA_H = Math.max(0, parseFloat(process.env.COBRO_ESPERA_HORAS) || 48);
const TIPOS = {
    paypal:      { nombre: 'PayPal',            auto: true },
    mercadopago: { nombre: 'Mercado Pago',      auto: false },
};

// ── Cifrado (Shield H08) ────────────────────────────────────────────────
// Orden de escritura: 1) sobre sh1 de Shield si está activo; 2) formato anterior con COBROS_CLAVE;
// 3) formato anterior con la clave derivada de JWT_SECRET (compatibilidad; con COBROS_SIN_JWT=1 se rechaza
// y la función falla cerrada con 503, sin afectar al resto de la plataforma). La lectura acepta los tres.
// El sobre no se liga al usuario: el mismo texto se copia al retiro (Pago.datosCobro) y el usuario puede renombrarse.
const shield = require('../modulos/shield/cripto');
const CTX = { proposito: 'cobros', coleccion: 'usuarios', doc: 'cobro', campo: 'cifrado' };
const sha = s => crypto.createHash('sha256').update(s).digest();
const sinJwt = (env = process.env) => env.COBROS_SIN_JWT === '1';
const claveCobros = (env = process.env) => env.COBROS_CLAVE ? sha(env.COBROS_CLAVE) : null;
const claveJwt = (env = process.env) => sinJwt(env) ? null : sha(`${env.JWT_SECRET || ''}:cobros`);
const sh = () => { try { return shield(); } catch (_) { return null; } };   // KMS sin iniciar → como inactivo
let avisado = 0;

function cifrarLegado(obj, k) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', k, iv);
    const datos = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
    return [iv, c.getAuthTag(), datos].map(b => b.toString('base64')).join('.');
}
function descifrarLegado(txt, k) {
    try {
        const [iv, tag, datos] = String(txt || '').split('.').map(x => Buffer.from(x, 'base64'));
        // authTagLength fijo: sin él, GCM acepta una etiqueta truncada a 4 bytes (falsificación más barata).
        const d = crypto.createDecipheriv('aes-256-gcm', k, iv, { authTagLength: 16 });
        d.setAuthTag(tag);
        return JSON.parse(Buffer.concat([d.update(datos), d.final()]).toString('utf8'));
    } catch (_) { return null; }
}
function cifrar(obj, env = process.env) {
    const s = sh();
    if (s?.activo) return s.encryptField(JSON.stringify(obj), CTX);
    const k = claveCobros(env) || claveJwt(env);
    if (!k) { const e = new Error('Los métodos de cobro están en mantenimiento. Inténtalo más tarde.'); e.status = 503; throw e; }
    if (!env.COBROS_CLAVE && env.NODE_ENV === 'production' && Date.now() - avisado > 3600e3) {
        avisado = Date.now();
        require('../modulos/logger').warn?.('[cobros] datos de cobro cifrados con la clave derivada de JWT_SECRET: configura Shield o COBROS_CLAVE (H08)');
    }
    return cifrarLegado(obj, k);
}
/** Datos del sobre, o null si no se puede abrir (corrupto, clave equivocada o ausente). Nunca lanza. */
function descifrar(txt, env = process.env) {
    const s = sh();
    if (s?.esSobre(txt)) { try { return JSON.parse(s.decryptField(txt, CTX)); } catch (_) { return null; } }
    for (const k of [claveCobros(env), claveJwt(env)]) {
        const d = k && descifrarLegado(txt, k);
        if (d) return d;
    }
    return null;
}
const esSobreShield = txt => !!sh()?.esSobre(txt);

// ── Validación ──────────────────────────────────────────────────────────
const txt = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const soloDig = v => String(v ?? '').replace(/[\s.-]/g, '');
const fin = (v, n = 4) => '•••• ' + String(v).slice(-n);
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const enmEmail = e => e.replace(/^(.{1,2})[^@]*(@.*)$/, (_, a, b) => a + '•••' + b);

/** Devuelve { datos, resumen } o lanza un Error con mensaje para el usuario. */
function validar(tipo, d = {}) {
    const mal = m => { const e = new Error(m); e.status = 400; throw e; };
    if (!TIPOS[tipo]) mal('Método de cobro no válido');
    const titular = txt(d.titular, 80);
    if (tipo === 'paypal') {
        const email = txt(d.email, 120).toLowerCase();
        if (!emailOk(email)) mal('Escribe el email de tu cuenta PayPal');
        return { datos: { email }, resumen: `PayPal · ${enmEmail(email)}`, paypalEmail: email };
    }
    if (titular.length < 3) mal('Escribe el nombre completo del titular');
    // mercadopago
    const cuenta = txt(d.cuenta, 120).toLowerCase();
    const esCel = /^3\d{9}$/.test(soloDig(cuenta));
    if (!esCel && !emailOk(cuenta)) mal('Escribe el email o el celular de tu cuenta de Mercado Pago');
    const valor = esCel ? soloDig(cuenta) : cuenta;
    return { datos: { cuenta: valor, titular }, resumen: `Mercado Pago · ${esCel ? fin(valor) : enmEmail(valor)} · ${titular}` };
}

/** Método vigente del usuario (incluye el PayPal antiguo, guardado solo como email). */
function metodoDe(u) {
    if (u?.cobro?.tipo) return { tipo: u.cobro.tipo, resumen: u.cobro.resumen, cifrado: u.cobro.cifrado, actualizado: u.cobro.actualizado };
    // PayPal antiguo: si no se puede cifrar (COBROS_SIN_JWT sin clave), el retiro conserva paypalEmail y el admin lo usa
    if (u?.paypalEmail) { let c = ''; try { c = cifrar({ email: u.paypalEmail }); } catch (_) {}
        return { tipo: 'paypal', resumen: `PayPal · ${enmEmail(u.paypalEmail)}`, cifrado: c, actualizado: null }; }
    return null;
}

function registrar(app, { verificarToken, verificarAdmin, Usuario, logger, sendEmail, plantillaAviso }) {
    const ok = (res, d) => res.json({ success: true, ...d });
    const err = (res, code, error) => res.status(code).json({ success: false, error });

    /** Hasta cuándo están en espera los retiros tras cambiar el método (null si no hay espera). */
    const esperaHasta = u => {
        const t = u?.cobro?.esperaHasta ? new Date(u.cobro.esperaHasta) : null;
        return t && t > new Date() ? t : null;
    };

    app.get('/economia/metodo-cobro', verificarToken, async (req, res) => {
        const u = await Usuario.findOne({ usuario: req.usuario }).select('cobro paypalEmail').lean().catch(() => null);
        if (!u) return err(res, 404, 'Usuario no encontrado');
        const m = metodoDe(u);
        ok(res, {
            metodo: m ? { tipo: m.tipo, nombre: TIPOS[m.tipo]?.nombre, resumen: m.resumen, actualizado: m.actualizado } : null,
            esperaHasta: esperaHasta(u), tipos: Object.entries(TIPOS).map(([id, t]) => ({ id, nombre: t.nombre })), esperaHoras: ESPERA_H,
        });
    });

    const Limites = require('../modulos/limites');
    app.put('/economia/metodo-cobro', verificarToken, async (req, res) => {
        try {
            const u = await Usuario.findOne({ usuario: req.usuario }).select('usuario email password cobro paypalEmail solicitudPagoPendiente').lean();
            if (!u) return err(res, 404, 'Usuario no encontrado');
            // Máximo 5 intentos de contraseña cada 15 min (un token robado no sirve para adivinarla)
            const kI = `cobro-pass:${req.usuario}`;   // contador en Mongo: no se reinicia con un despliegue
            // El intento se reserva ANTES de comparar: con «¿lleno? → probar → sumar» muchas peticiones a la vez probaban de más
            if (!(await Limites.reservar(kI, 15 * Limites.MIN, 5))) return err(res, 429, 'Demasiados intentos. Espera 15 minutos.');
            if (!req.body?.password || !(await bcrypt.compare(String(req.body.password), u.password || ''))) { require('../modulos/shield/auditoria').evento('método de cobro: contraseña incorrecta', req.usuario, req.ip, '', 401); return err(res, 401, 'La contraseña no es correcta'); }
            await Limites.reiniciar(kI, 15 * Limites.MIN);   // acertó: se olvidan los fallos
            if (u.solicitudPagoPendiente) return err(res, 409, 'Tienes un retiro pendiente: espera a que se procese para cambiar el método de cobro');
            const { datos, resumen, paypalEmail } = validar(String(req.body.tipo || ''), req.body.datos || {});
            const tenia = !!metodoDe(u);
            const cobro = { tipo: req.body.tipo, cifrado: cifrar(datos), resumen, actualizado: new Date(),
                esperaHasta: tenia && ESPERA_H > 0 ? new Date(Date.now() + ESPERA_H * 3600e3) : null };
            const guardado = await Usuario.updateOne({ usuario: req.usuario, solicitudPagoPendiente: { $ne: true }, 'cobro.actualizado': u.cobro?.actualizado || null, paypalEmail: u.paypalEmail || { $in: ['', null] } }, { $set: { cobro, ...(paypalEmail ? { paypalEmail } : {}) } });
            if (!guardado.matchedCount) return err(res, 409, 'El método o el retiro cambió mientras lo configurabas. Actualiza e inténtalo de nuevo.');
            logger.info(`[cobros] @${req.usuario} configuró su método de cobro: ${TIPOS[cobro.tipo].nombre}`);
            require('../modulos/shield/auditoria').evento('método de cobro cambiado', req.usuario, req.ip, TIPOS[cobro.tipo].nombre + (cobro.esperaHasta ? ' · retiros en espera' : ''));
            if (tenia && u.email) sendEmail?.({ to: u.email, subject: '🔐 Cambiaste tu método de cobro en Lurveta',
                html: plantillaAviso ? plantillaAviso(u.usuario, `Tu método de cobro ahora es: <b>${resumen}</b>. Por seguridad, los retiros quedan en espera ${ESPERA_H} horas. Si no fuiste tú, cambia tu contraseña y escríbenos de inmediato.`)
                    : `Tu método de cobro ahora es: ${resumen}. Si no fuiste tú, cambia tu contraseña y escríbenos.` }).catch?.(() => {});
            ok(res, { metodo: { tipo: cobro.tipo, nombre: TIPOS[cobro.tipo].nombre, resumen }, esperaHasta: cobro.esperaHasta,
                mensaje: cobro.esperaHasta ? `Guardado. Por seguridad podrás retirar desde el ${cobro.esperaHasta.toLocaleString('es-CO')}.` : 'Método de cobro guardado' });
        } catch (e) {
            if (e.status) return err(res, e.status, e.message);
            logger.error(`[cobros] guardar: ${e.message}`); err(res, 500, 'No se pudo guardar el método de cobro');
        }
    });

    // Admin: datos completos para hacer la transferencia. Es POST para que quede en la
    // auditoría del panel (las consultas GET no se registran) y avise al dueño.
    if (verificarAdmin) app.post('/admin/finanzas/datos-cobro/:pagoId', verificarAdmin, async (req, res) => {
        try {
            const mongoose = require('mongoose');
            if (!mongoose.isValidObjectId(req.params.pagoId)) return err(res, 404, 'Pago no encontrado');
            const p = await mongoose.model('Pago').findById(req.params.pagoId).select('usuario metodo datosCobro paypalEmail monto').lean();
            if (!p) return err(res, 404, 'Pago no encontrado');
            const datos = p.datosCobro ? descifrar(p.datosCobro) : (p.paypalEmail ? { email: p.paypalEmail } : null);
            if (!datos) return err(res, 409, 'No se pudieron leer los datos de cobro (¿cambió la clave de Shield, COBROS_CLAVE o JWT_SECRET?)');
            logger.warn(`[cobros] Admin @${req.admin?.usuario || '?'} consultó los datos de cobro del pago ${p._id} (@${p.usuario})`);
            // Queda en el historial del retiro: registrar un pago manual exige haber visto antes estos datos
            const auditado = await mongoose.model('Pago').updateOne({ _id: p._id }, { $push: { historial: { $each: [{ fecha: new Date(), accion: 'datos_consultados', por: String(req.admin?.usuario || 'admin').slice(0, 40), detalle: '' }], $slice: -100 } } });
            if (!auditado.matchedCount) return err(res, 409, 'El retiro cambió; vuelve a cargarlo.');
            res.set('Cache-Control', 'no-store');
            ok(res, { usuario: p.usuario, metodo: p.metodo || 'paypal', nombre: TIPOS[p.metodo || 'paypal']?.nombre, datos, monto: p.monto });
        } catch (e) { logger.error(`[cobros] datos admin: ${e.message}`); err(res, 500, 'Error al leer los datos'); }
    });

    return { metodoDe, esperaHasta, TIPOS, validar, cifrar, descifrar };
}

module.exports = { registrar, validar, cifrar, descifrar, metodoDe, TIPOS, esSobreShield, _legado: { cifrarLegado, descifrarLegado, claveCobros, claveJwt } };
