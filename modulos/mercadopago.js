/**
 * Mercado Pago (API de pagos + Card Payment Brick) para cobrar con tarjeta.
 *
 * - El formulario de la tarjeta lo dibuja Mercado Pago (Brick): Lurveta recibe solo
 *   un token de un uso, nunca el número de la tarjeta.
 * - El servidor fija el monto (nunca el navegador) y crea el pago con clave de
 *   idempotencia: reintentar no cobra dos veces.
 * - La moneda sale de la cuenta (Colombia → COP). Los precios de Lurveta están en
 *   USD y se convierten con MERCADOPAGO_TASA_USD (moneda local por 1 USD).
 *
 * Variables: MERCADOPAGO_ACCESS_TOKEN y MERCADOPAGO_PUBLIC_KEY (se aceptan también
 * MP_ACCESS_TOKEN / MP_PUBLIC_KEY), más MERCADOPAGO_WEBHOOK_SECRET de la aplicación.
 * Opcional: MERCADOPAGO_TASA_USD.
 */
'use strict';

const https = require('https');
const { createHmac, timingSafeEqual } = require('node:crypto');

const limpio = v => String(v ?? '').trim().replace(/^(['"])(.*)\1$/s, '$2').trim();
// Moneda de cada país de Mercado Pago (site_id de la cuenta)
const MONEDA_SITIO = { MCO: 'COP', MLM: 'MXN', MLA: 'ARS', MLB: 'BRL', MLC: 'CLP', MPE: 'PEN', MLU: 'UYU' };
// Tasas de respaldo SOLO si no se configura MERCADOPAGO_TASA_USD (conviene fijarla)
const TASA_RESPALDO = { COP: 4000, MXN: 18, PEN: 3.8, CLP: 950, BRL: 5.5, UYU: 40, ARS: 1200 };
// Monedas sin decimales en Mercado Pago
const SIN_DECIMALES = new Set(['COP', 'CLP']);

function crear({ transporte, env = process.env } = {}) {
    const token = () => limpio(env.MERCADOPAGO_ACCESS_TOKEN || env.MP_ACCESS_TOKEN);
    const publicKey = () => limpio(env.MERCADOPAGO_PUBLIC_KEY || env.MP_PUBLIC_KEY);
    const configurado = () => !!(token() && publicKey());

    const secretoWebhook = () => limpio(env.MERCADOPAGO_WEBHOOK_SECRET);
    const webhookConfigurado = () => Boolean(secretoWebhook());
    // Shield H10. Modo: 'sin' (sin secreto: el pago se consulta igual con nuestro token), 'exigir' (con secreto) u
    // 'observar' (con secreto y MERCADOPAGO_WEBHOOK_MODO=observar: comprueba y registra, no rechaza; para activar
    // de forma gradual). Ventana anti-repetición: MERCADOPAGO_WEBHOOK_TOLERANCIA_S (0 = no se comprueba).
    const modoFirma = () => !webhookConfigurado() ? 'sin' : limpio(env.MERCADOPAGO_WEBHOOK_MODO) === 'observar' ? 'observar' : 'exigir';
    const toleranciaS = () => Math.max(0, parseInt(limpio(env.MERCADOPAGO_WEBHOOK_TOLERANCIA_S), 10) || 0);
    /** Manifiesto oficial: id:[data.id de la URL];request-id:[x-request-id];ts:[ts]; HMAC-SHA256 con el secreto. */
    function verificarFirmaWebhook(id, requestId, firma, { ahora = Date.now() } = {}) {
        const secreto = secretoWebhook();
        if (!secreto) return { ok: false, motivo: 'sin_secreto' };
        if (typeof id !== 'string' || !/^\d{5,20}$/.test(id)
            || typeof requestId !== 'string' || !/^[\w.-]{1,128}$/.test(requestId)
            || typeof firma !== 'string' || firma.length > 256) return { ok: false, motivo: 'formato' };

        const campos = new Map();
        for (const par of firma.split(',')) {
            const [clave, valor, extra] = par.trim().split('=');
            if (!valor || extra !== undefined || campos.has(clave)) return { ok: false, motivo: 'formato' };
            campos.set(clave, valor);
        }
        const ts = campos.get('ts'), v1 = campos.get('v1');
        if (!/^\d{10}(?:\d{3})?$/.test(ts || '') || !/^[a-f0-9]{64}$/i.test(v1 || '')) return { ok: false, motivo: 'formato' };
        const esperado = createHmac('sha256', secreto).update(`id:${id};request-id:${requestId};ts:${ts};`).digest();
        if (!timingSafeEqual(esperado, Buffer.from(v1, 'hex'))) return { ok: false, motivo: 'firma' };
        const desfaseS = Math.round((ahora - (ts.length === 13 ? +ts : +ts * 1000)) / 1000);
        const tol = toleranciaS();
        if (tol && Math.abs(desfaseS) > tol) return { ok: false, motivo: 'caducada', desfaseS };
        return { ok: true, desfaseS };
    }
    const firmaWebhookValida = (id, requestId, firma) => verificarFirmaWebhook(id, requestId, firma).ok;

    function req(method, path, body, extra = {}) {
        if (transporte) return transporte(method, path, body, extra);
        const payload = body ? JSON.stringify(body) : '';
        return new Promise((resolve, reject) => {
            const r = https.request({
                hostname: 'api.mercadopago.com', path, method, timeout: 25000,
                headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload), ...extra },
            }, res => {
                let d = ''; res.on('data', c => d += c);
                res.on('end', () => { let j = {}; try { j = d ? JSON.parse(d) : {}; } catch (_) {} resolve({ status: res.statusCode, data: j }); });
            });
            r.on('timeout', () => r.destroy(new Error('Mercado Pago no respondió a tiempo')));
            r.on('error', reject);
            if (payload) r.write(payload);
            r.end();
        });
    }

    let estado = { ok: null, motivo: '', detalle: '', moneda: '', sitio: '' };
    async function verificar() {
        if (!configurado()) return (estado = { ok: false, motivo: 'sin_configurar', detalle: 'Faltan MERCADOPAGO_ACCESS_TOKEN / MERCADOPAGO_PUBLIC_KEY', moneda: '', sitio: '' });
        try {
            const r = await req('GET', '/users/me');
            if (r.status === 200 && r.data.site_id) {
                const moneda = MONEDA_SITIO[r.data.site_id] || 'USD';
                estado = { ok: true, motivo: '', detalle: '', moneda, sitio: r.data.site_id, prueba: /^TEST-/.test(token()) };
            } else {
                estado = { ok: false, motivo: 'credenciales_invalidas', moneda: '', sitio: '',
                    detalle: `Mercado Pago rechazó MERCADOPAGO_ACCESS_TOKEN (HTTP ${r.status}). Cópialo completo desde mercadopago.com → Tu negocio → Configuración → Credenciales (de producción: empieza por APP_USR-).` };
            }
        } catch (e) {
            estado = { ok: false, motivo: 'no_disponible', moneda: '', sitio: '', detalle: `No se pudo contactar a Mercado Pago: ${e.message.slice(0, 160)}` };
        }
        return estado;
    }
    const activo = () => configurado() && estado.ok === true;
    const tasa = () => {
        const t = parseFloat(limpio(env.MERCADOPAGO_TASA_USD));
        return Number.isFinite(t) && t > 0 ? t : (TASA_RESPALDO[estado.moneda] || 1);
    };
    const tasaConfigurada = () => Number.isFinite(parseFloat(limpio(env.MERCADOPAGO_TASA_USD)));

    /** Precio en moneda local: COP redondeado hacia arriba a la centena (US$1 → $4.000). */
    function montoLocal(usd) {
        const m = usd * tasa();
        if (SIN_DECIMALES.has(estado.moneda)) return Math.ceil(m / 100) * 100;
        return Math.ceil(m * 100) / 100;
    }

    /**
     * Cobra con el token del Brick. `producto` y `monto` los decide el servidor.
     * Devuelve { id, status, detalle } (status: approved | in_process | pending | rejected).
     */
    async function pagar({ formData, monto, descripcion, referencia, idempotencia, notificacion, email }) {
        const f = formData || {};
        if (!f.token || !f.payment_method_id) { const e = new Error('Faltan los datos de la tarjeta'); e.status = 400; throw e; }
        const cuerpo = {
            transaction_amount: monto,
            token: String(f.token),
            description: String(descripcion).slice(0, 200),
            installments: 1,
            payment_method_id: String(f.payment_method_id),
            issuer_id: f.issuer_id ? String(f.issuer_id) : undefined,
            payer: {
                email: String(f.payer?.email || email || '').slice(0, 120),
                identification: f.payer?.identification?.number ? { type: String(f.payer.identification.type || '').slice(0, 10), number: String(f.payer.identification.number).slice(0, 20) } : undefined,
            },
            external_reference: referencia,
            statement_descriptor: 'LURVETA',
            notification_url: notificacion || undefined,
            binary_mode: false,
        };
        const r = await req('POST', '/v1/payments', cuerpo, { 'X-Idempotency-Key': idempotencia });
        if (r.status !== 201 && r.status !== 200) {
            const e = new Error(traducirError(r.data)); e.status = 402; e.detalle = JSON.stringify(r.data).slice(0, 300); e.incierto = r.status >= 500; throw e;
        }
        return { id: String(r.data.id), status: r.data.status, detalle: r.data.status_detail, monto: r.data.transaction_amount, referencia: r.data.external_reference };
    }

    const aPago = x => ({ id: String(x.id), status: x.status, detalle: x.status_detail, monto: x.transaction_amount, moneda: x.currency_id, referencia: x.external_reference,
        reembolsado: Number(x.transaction_amount_refunded) || 0, creado: x.date_created || null });
    async function obtener(id) {
        const r = await req('GET', `/v1/payments/${encodeURIComponent(id)}`);
        return r.status === 200 ? aPago(r.data) : null;
    }

    // ── Checkout Pro: la ventana de Mercado Pago (tarjeta, PSE o saldo). La usan la app de Nexa y la web (modulos/compras.js) ──
    /** Crea la ventana de pago. El monto lo pone el servidor. Sin efectivo: puede tardar días y deja compras a medias. → { id, url } */
    async function crearPreferencia({ producto, titulo, monto, referencia, vuelta, correo, expira, notificacion, idempotencia }) {
        const r = await req('POST', '/checkout/preferences', {
            items: [{ id: producto, title: String(titulo).slice(0, 200), quantity: 1, unit_price: monto, currency_id: estado.moneda }],
            payer: correo ? { email: String(correo).slice(0, 120) } : undefined,
            external_reference: referencia, statement_descriptor: 'LURVETA', binary_mode: false,
            back_urls: { success: vuelta, pending: vuelta, failure: vuelta }, auto_return: 'approved',
            payment_methods: { excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }], installments: 1 },
            expires: true, expiration_date_to: new Date(expira).toISOString(),
            notification_url: notificacion || undefined,
        }, { 'X-Idempotency-Key': idempotencia });
        const url = estado.prueba ? r.data?.sandbox_init_point || r.data?.init_point : r.data?.init_point;
        if ((r.status !== 201 && r.status !== 200) || !r.data?.id || !/^https:\/\/([a-z0-9-]+\.)*mercadopago\.com(\.[a-z]{2})?\//.test(url || '')) {
            const e = new Error('Mercado Pago no pudo abrir la ventana de pago. Inténtalo de nuevo.'); e.status = 502; e.detalle = JSON.stringify(r.data || {}).slice(0, 300); throw e;
        }
        return { id: String(r.data.id), url };
    }
    /** Cierra una ventana que ya no se va a usar, para que nadie pague dos veces. */
    async function vencerPreferencia(id) {
        if (!/^[\w-]{8,80}$/.test(String(id || ''))) return false;
        const r = await req('PUT', `/checkout/preferences/${id}`, { expires: true, expiration_date_to: new Date(Date.now() - 1000).toISOString() });
        return r.status === 200;
    }
    /** Los pagos hechos con esa referencia, del más nuevo al más viejo. null si no se pudo consultar. */
    async function buscarPorReferencia(referencia) {
        const r = await req('GET', `/v1/payments/search?sort=date_created&criteria=desc&limit=20&external_reference=${encodeURIComponent(referencia)}`);
        if (r.status !== 200 || !Array.isArray(r.data?.results)) return null;
        return r.data.results.filter(x => x.external_reference === referencia).map(aPago);
    }

    return { activo, configurado, verificar, webhookConfigurado, firmaWebhookValida, verificarFirmaWebhook, modoFirma, estado: () => ({ ...estado }), publicKey, tasa, tasaConfigurada, montoLocal, pagar, obtener, crearPreferencia, vencerPreferencia, buscarPorReferencia, req };
}

/** Motivo de rechazo en lenguaje claro (status_detail de Mercado Pago). */
function traducirRechazo(detalle) {
    const m = {
        cc_rejected_insufficient_amount: 'La tarjeta no tiene fondos suficientes.',
        cc_rejected_bad_filled_security_code: 'El código de seguridad (CVV) es incorrecto.',
        cc_rejected_bad_filled_date: 'La fecha de vencimiento es incorrecta.',
        cc_rejected_bad_filled_card_number: 'El número de la tarjeta es incorrecto.',
        cc_rejected_bad_filled_other: 'Revisa los datos de la tarjeta.',
        cc_rejected_call_for_authorize: 'Tu banco pide que autorices este pago. Llama al banco e inténtalo de nuevo.',
        cc_rejected_card_disabled: 'La tarjeta está desactivada. Actívala con tu banco o usa otra.',
        cc_rejected_duplicated_payment: 'Ya hiciste un pago igual hace un momento.',
        cc_rejected_high_risk: 'El pago fue rechazado por seguridad. Prueba con otra tarjeta.',
        cc_rejected_max_attempts: 'Llegaste al límite de intentos. Usa otra tarjeta.',
        cc_rejected_blacklist: 'No se pudo procesar el pago con esta tarjeta.',
        cc_rejected_other_reason: 'El banco rechazó el pago. Prueba con otra tarjeta.',
    };
    return m[detalle] || 'El pago fue rechazado. Prueba con otra tarjeta.';
}
function traducirError(data) {
    const c = data?.cause?.[0]?.code;
    if (c === 2006 || c === 2062 || /token/i.test(data?.message || '')) return 'Los datos de la tarjeta vencieron. Vuelve a escribirlos.';
    return 'No se pudo procesar el pago con Mercado Pago. Inténtalo de nuevo.';
}

module.exports = { crear, traducirRechazo, MONEDA_SITIO };
