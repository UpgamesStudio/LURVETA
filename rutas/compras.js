/**
 * rutas/compras.js — Comprar un plan en la ventana de Mercado Pago o PayPal (app de Nexa y web). La lógica: modulos/compras.js.
 *
 *   POST /tienda/ventana               { producto: 'plan:pase30', medio: 'mercadopago'|'paypal', canal?, visto? } → { compra, url }
 *        `visto`: el precio en dólares que mostró la pantalla; si ya cambió responde 409 PRECIO_CAMBIO y no cobra
 *   GET  /tienda/ventana               la compra viva de la cuenta, ya comprobada con el proveedor → { compra | null }
 *   GET  /tienda/ventana/:id           cómo va esa compra (pregunta al proveedor; si está pagada, entrega) → { compra }
 *   POST /tienda/ventana/:id/cancelar  la persona salió sin pagar → { compra }
 *   GET  /pagos/vuelta/:id             a donde vuelve la ventana de pago: devuelve a la app o a la web. No cambia nada.
 *
 * El plan se enciende con la respuesta del proveedor (aviso o consulta), nunca por lo que diga la app o esta dirección.
 */
'use strict';
const Compras = require('../modulos/compras');
const Limites = require('../modulos/limites');
const { canalDe } = require('../modulos/nexus/planApp');

const enLog = v => String(v ?? '').replace(/[\r\n\u2028\u2029]/g, '').slice(0, 120);

function registrar(app, { verificarToken, Usuario, tienda, paypal, mongoose, repo, urlApi, notificacionMP, logger, sinReloj = false }) {
    const C = Compras.crear({
        repo: repo || Compras.repoMongo(mongoose), mp: tienda.mp, paypal, logger,
        parsear: tienda.parsear, precioUsd: tienda.precioUsd, precioAnterior: tienda.precioAnterior, cambioPrecio: tienda.cambioPrecio, descripcion: tienda.descripcion, validar: tienda.validarCompra, traducirRechazo: tienda.traducirRechazo,
        aplicarPagoMP: tienda.aplicarPagoMP, confirmarPayPal: tienda.confirmarPayPal, urlApi, notificacionMP,
        puedePagar: async usuario => { const u = await Usuario.findOne({ usuario }).select('email listaNegraAdmin').lean(); return !u || u.listaNegraAdmin ? null : u.email || ''; },
        alDoble: (c, ids) => {
            require('../modulos/shield/auditoria').evento('pago: dos pagos por la misma compra', c.usuario, '', `${c.producto} · MP ${ids.join(', ')} · revisar devolución`, 409);
            logger.error(`[compras] ${c._id}: ${ids.length} pagos aprobados en la misma ventana; revisar devolución`);
        },
    });
    tienda.vincular({ antesDePagar: C.antesDePagar });   // tarjeta, PayPal y Lurs de la web miran antes si hay un pago en revisión
    const ok = (res, d) => res.json({ success: true, ...d });
    const envolver = fn => async (req, res) => {
        try { await fn(req, res); }
        catch (e) {
            if (e.status) { if (e.detalle) logger.warn(`[compras] ${e.detalle}`); return res.status(e.status).json({ success: false, error: e.message, ...(e.code ? { code: e.code } : {}), ...(e.extra || {}) }); }
            logger.error(`[compras] ${e.message}`);
            res.status(500).json({ success: false, error: 'No se pudo completar. Inténtalo en un momento.' });
        }
    };
    const calma = (max) => async (req, res, next) => (await Limites.permitir(`ventana:${max}:${req.usuario}`, [[Limites.MIN, max]])) ? next()
        : res.status(429).json({ success: false, error: 'Vas muy rápido. Espera un momento.' });

    app.post('/tienda/ventana', verificarToken, calma(6), envolver(async (req, res) => {
        const canal = canalDe(req) === 'publica' ? 'publica' : req.body?.canal === 'prueba' ? 'prueba' : 'web';
        const { url, ...compra } = await C.iniciar(req.usuario, { producto: req.body?.producto, medio: req.body?.medio, canal, visto: req.body?.visto });
        logger.info(`[compras] @${enLog(req.usuario)}: ventana de ${enLog(compra.medio)} para ${enLog(compra.producto)} (${canal})`);
        ok(res, { compra, url });
    }));
    app.get('/tienda/ventana', verificarToken, calma(40), envolver(async (req, res) => ok(res, { compra: await C.actual(req.usuario) })));
    app.get('/tienda/ventana/:id', verificarToken, calma(40), envolver(async (req, res) => ok(res, { compra: await C.estado(req.usuario, req.params.id) })));
    app.post('/tienda/ventana/:id/cancelar', verificarToken, calma(20), envolver(async (req, res) => ok(res, { compra: await C.cancelar(req.usuario, req.params.id) })));

    app.get('/pagos/vuelta/:id', envolver(async (req, res) => {
        const id = String(req.params.id || '');
        const c = /^[a-f\d]{24}$/.test(id) ? await (repo || C.repo).leer(id) : null;
        const v = Compras.paginaVuelta(c, req.query.no === '1');
        if (v.redirigir) return res.redirect(302, v.redirigir);
        res.set('Cache-Control', 'no-store'); res.set('Referrer-Policy', 'no-referrer');
        res.type('html').send(v.html);
    }));

    if (!sinReloj) setInterval(() => C.revisar().then(n => { if (n) logger.info(`[compras] ${n} compra(s) encendidas sin esperar el aviso`); }).catch(e => logger.error(`[compras] revisar: ${e.message}`)), 60e3).unref();
    return C;
}
module.exports = { registrar };
