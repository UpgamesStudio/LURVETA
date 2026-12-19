/**
 * Acceso directo (LEGADO): era saltarse la página puente. La descarga ya es directa y gratis para todos
 * (GET /descargas/:id), así que la interfaz nueva no llama a estas rutas; se conservan para clientes en caché,
 * para los accesos ya comprados y para completar pagos con tarjeta cobrados antes del cambio.
 *
 * - Los accesos comprados antes siguen desbloqueados en esa cuenta
 *   (registro en `accesos_directos`).
 * - `entregarPagado` solo completa pagos con tarjeta ya cobrados antes del cambio.
 * - Las transacciones viven en la misma colección que las del live (LiveTx),
 *   así que la liberación, el reverso por contracargo y el retiro las cubren.
 */
'use strict';

const Derechos = require('../modulos/derechos');
const StatsItems = require('../modulos/statsItems');
const mongoose = require('mongoose');
const L = require('../modulos/live');
const UC = require('../modulos/upcoins');

const PRECIO_USD     = 1.00;
const PRECIO_MONEDAS = Math.round(PRECIO_USD / L.MONEDA_USD);   // 50 UpCoins
const REPARTO        = require('../modulos/reparto');
const PARTE_CREADOR  = REPARTO.ACCESO_CREADOR;   // 25 %

const AccesoSchema = new mongoose.Schema({
    usuario: { type: String, required: true },
    juegoId: { type: String, required: true },
    via:     { type: String, enum: ['monedas', 'tarjeta_paypal', 'tarjeta_mp', 'saldo'], required: true },
    fecha:   { type: Date, default: Date.now },
}, { collection: 'accesos_directos', timestamps: false });
AccesoSchema.index({ usuario: 1, juegoId: 1 }, { unique: true });
const Acceso = mongoose.models.Acceso || mongoose.model('Acceso', AccesoSchema);

function registrar(app, { verificarToken, Juego, Usuario, LiveTx, logger }) {
    const ok = (res, d) => res.json({ success: true, ...d });
    const err = (res, code, error, extra) => res.status(code).json({ success: false, error, ...extra });
    const r4 = n => Math.round(n * 10000) / 10000;

    async function cargarJuego(id) {
        if (!mongoose.isValidObjectId(id)) return null;
        const j = await Juego.findById(id).select('link usuario status title category pagoPausado').lean();
        return j && j.status === 'aprobado' && j.link ? j : null;
    }

    // Abona al creador su parte (retenida) y le suma la descarga. H23: con tarjeta o con el fondo del pase no hay
    // UpCoins ganados de por medio → con la política activa llega como UpCoins no retirables
    async function abonarCreador(juego, tx) {
        await UC.ledger.conciliar(Usuario, LiveTx, tx);
        Juego.updateOne({ _id: juego._id }, { $inc: { descargasEfectivas: 1 } }).catch(() => {});
        StatsItems.sumar(String(juego._id), juego.usuario, { d: 1, g: tx.creadorUsd });
    }
    const datosTx = (juego, usuario, extra) => {
        const creadorUsd = r4(PRECIO_USD * PARTE_CREADOR);
        const retener = L.RETENCION_DIAS > 0;
        return {
            tipo: 'acceso', usuario, destinatario: juego.usuario, monedas: PRECIO_MONEDAS, usd: PRECIO_USD,
            creadorUsd, plataformaUsd: r4(PRECIO_USD - creadorUsd), juegoId: String(juego._id),
            estado: retener ? 'retenida' : 'liberada', liberarEn: retener ? new Date(Date.now() + L.RETENCION_DIAS * 864e5) : null,
            ...extra,
        };
    };
    const desbloquear = (usuario, juegoId, via) =>
        Acceso.updateOne({ usuario, juegoId }, { $setOnInsert: { via, fecha: new Date() } }, { upsert: true }).catch(e => { if (e.code !== 11000) throw e; });

    // Estado: si ya está desbloqueado (acceso comprado antes o publicación propia), el
    // enlace; y si el usuario tiene Premium, que es lo único que salta la espera.
    app.get('/acceso-directo/:id', verificarToken, async (req, res) => {
        try {
            const juego = await cargarJuego(req.params.id);
            if (!juego) return err(res, 404, 'Publicación no disponible');
            const [acc, u] = await Promise.all([
                Acceso.exists({ usuario: req.usuario, juegoId: String(juego._id) }),
                Usuario.findOne({ usuario: req.usuario }).select('planId planHasta').lean(),
            ]);
            const propio = juego.usuario === req.usuario;
            const pase = Derechos.premium(u) ? { plan: u.planId, hasta: u.planHasta } : null;
            ok(res, { desbloqueado: !!acc || propio, link: acc || propio ? juego.link : undefined, pase, soloPremium: true });
        } catch (e) { logger.error(`[acceso] estado: ${e.message}`); err(res, 500, 'Error al consultar el acceso'); }
    });

    // La compra de acceso directo POR PUBLICACIÓN se retiró: ningún pago queda atado a
    // un enlace concreto. Saltar la espera es solo un beneficio de Premium (global, igual
    // para todas las publicaciones). Los accesos comprados antes se siguen respetando
    // (GET de arriba) y `entregarPagado` queda para pagos con tarjeta ya cobrados.
    const VENTA_RETIRADA = 'El acceso directo por publicación ya no se vende: la descarga es directa y gratis para todos.';
    app.post(['/acceso-directo/:id/monedas', '/acceso-directo/:id/orden', '/acceso-directo/:id/capturar'], verificarToken,
        (req, res) => err(res, 410, VENTA_RETIRADA, { soloPremium: true }));

    /** Entrega un acceso ya cobrado (tarjeta, PayPal o saldo). Idempotente por ref. */
    async function entregarPagado({ usuario, juegoId, ref, captureId = '', via, metodo }) {
        const juego = await cargarJuego(juegoId);
        if (!juego) { const e = new Error('Publicación no disponible'); e.status = 404; throw e; }
        try {
            const pagado = via === 'saldo' ? { deCompradas: 0, deGanadas: PRECIO_MONEDAS } : null;   // con saldo ganado sigue siendo retirable
            const tx = await LiveTx.create(datosTx(juego, usuario, { ref, captureId, monedas: 0, metodo, ...UC.trazaCreador(pagado, UC.claseCreador(r4(PRECIO_USD * PARTE_CREADOR), pagado)) }));
            await desbloquear(usuario, String(juego._id), via);
            await abonarCreador(juego, tx);
            logger.info(`[acceso] @${usuario} desbloqueó ${juego._id} (${metodo})`);
        } catch (e) {
            if (e.code !== 11000) throw e;
            const previa = await LiveTx.findOne({ ref, usuario, juegoId: String(juego._id) }).lean();
            if (!previa || previa.estado === 'revertida') { const error = new Error('Acceso no disponible'); error.status = 409; throw error; }
            await UC.ledger.conciliar(Usuario, LiveTx, previa);
            await desbloquear(usuario, String(juego._id), via);
        }
        return { link: juego.link };
    }

    // F3: retirada la ruta heredada /acceso-directo/:id/pase (cobraba al fondo Premium, que ya no existe: Términos v8.6).
    // Los registros históricos con metodo 'pase' se conservan y el panel los sigue mostrando.
    return { Acceso, PRECIO_USD, PRECIO_MONEDAS, PARTE_CREADOR, entregarPagado, cargarJuego };
}

module.exports = { registrar, PRECIO_USD, PRECIO_MONEDAS };
