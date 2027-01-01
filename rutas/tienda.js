/**
 * Tienda de Lurveta: un catálogo y una entrega para todos los métodos de pago.
 *
 * Productos:  monedas:<paquete>  ·  acceso:<juegoId>  ·  plan:<pase7|pase30|pase365|avanzado30|avanzado365>
 * Métodos:    tarjeta (Mercado Pago) · PayPal · monedas · saldo de Lurveta
 *
 * Reglas:
 * - El precio lo calcula SIEMPRE el servidor a partir del producto.
 * - Cada cobro tiene una referencia única (LiveTx.ref): repetir la petición, el
 *   webhook o un doble clic nunca entrega dos veces.
 * - Los pases son PREPAGO: no hay cobros automáticos. Renovar o cambiar de plan
 *   suma días al vencimiento actual.
 * - El saldo no se puede gastar mientras hay un retiro pendiente (ese dinero ya
 *   está comprometido con el pago solicitado).
 */
'use strict';

const { createHash } = require('node:crypto');
const Derechos = require('../modulos/derechos');
const mongoose = require('mongoose');
const L = require('../modulos/live');
const MP = require('../modulos/mercadopago');
const REPARTO = require('../modulos/reparto');
const UC = require('../modulos/upcoins');
const PagosPC = require('../modulos/pagosPorConfirmar');
const Antifraude = require('../modulos/antifraude');
const Extras = require('../modulos/extras');
const Precios = require('../modulos/preciosPlanes');
const Limites = require('../modulos/limites');
const Ranking = require('../public/upgames-ranking');   // niveles, días y precios de la promoción

// Premium. `monedas` = precio en Lurs; `monedasRegalo` = Lurs de regalo, SOLO si se paga con dinero.
// `academy` = incluye Lurveta Academy completo mientras está vigente (rutas/academy.js). El semanal no lo incluye.
// `avanzado` = además sube el espacio de Business a STORAGE_AVANZADO_GB (modulos/archivos.js).
// Precios F3 aprobados por el dueño (comisión de la pasarela incluida, sin recargo). En Lurs sigue la equivalencia
// general (1 Lur = US$0,02). El regalo sube en proporción al precio (misma razón Lurs/US$ que tenía cada plan).
// `academyDesde`: un pago iniciado con el precio anterior (US$9,99 / US$59,99) y aprobado después conserva Academy.
// Las compras anteriores conservan lo que pagaron y recibieron: LiveTx guarda usd, planDias y planAcademy
// (modulos/vigenciasPremium.js reconstruye las que no lo guardaban).
const PLANES = [
    { id: 'pase7',   nombre: 'Premium 7 días',  dias: 7,   monedasRegalo: 75,   resumen: 'Ideal para probar', academy: false },
    { id: 'pase30',  nombre: 'Premium 30 días', dias: 30,  monedasRegalo: 140,  resumen: 'Incluye Lurveta Academy', destacado: true, academy: true, academyDesde: 9.99 },
    { id: 'pase365', nombre: 'Premium 1 año',   dias: 365, monedasRegalo: 2085, resumen: 'Academy todo el año', academy: true, academyDesde: 59.99 },
    { id: 'avanzado30',  nombre: 'Avanzado 30 días', dias: 30,  monedasRegalo: 190,  resumen: 'Todo Premium + 20 GB', academy: true, avanzado: true },
    { id: 'avanzado365', nombre: 'Avanzado 1 año',   dias: 365, monedasRegalo: 2915, resumen: 'Todo Premium + 20 GB todo el año', academy: true, avanzado: true },
].map(p => Object.defineProperties(p, {   // se leen en cada uso: el cambio de precio llega a todas partes a la vez (modulos/preciosPlanes.js)
    usd: { enumerable: true, get: () => Precios.de(p.id).usd }, monedas: { enumerable: true, get: () => Precios.de(p.id).monedas },
}));
// Beneficios de Premium mientras está vigente (se muestran en la tienda y en "Mi plan")
// Los GB para el espacio profesional solo se anuncian mientras el alojamiento de archivos funciona (no se vende lo que no funciona)
function beneficios() {
    const A = require('../modulos/archivos'), gb = A.premiumGb(), crea = PlanApp.crea();
    return [...delUso(), ...(crea ? [`Nexa te hace ${crea} en su app para Android. Gastan de tu uso de Nexa`] : []), ...BENEFICIOS_PASE,
        ...(A.disponibilidad().subidas && Number.isInteger(gb) && gb > 0 ? [`Tu espacio de Lurveta Business sube a ${gb} GB de alojamiento de archivos`] : [])];
}
const PlanApp = require('../modulos/nexus/planApp');
const usoDe = planId => Derechos.nexaPremiumTexto(/^avanzado/.test(planId || '') ? 'avanzado' : 'premium');   // lo que trae ese plan, dentro de una frase
const nexaPublico = () => ({ ...Derechos.nexaPremiumPublico(), ...(PlanApp.crea() ? { crea: PlanApp.crea() } : {}) });
const delUso = () => { const x = Derechos.nexaPremiumPublico(); return x.bolsa ? [x.textos.premium, 'Nexa con el modelo más potente'] : [`${x.texto} con el modelo más potente`]; };
const BENEFICIOS_PASE = [
    'Más visibilidad para tus publicaciones en el inicio',
    'Lurs de regalo al pagar con dinero',
    'Insignia ⭐ junto a tu nombre en el chat de los lives',
];
const BONO_PAQUETE = 0;   // F3: sin Lurs extra por Premium en paquetes (con el 90 % para creadores no cabe)
// Créditos de Nexa por mensajes: ya no se venden. Cuando se acaba el cupo, Nexa sigue con Lurs según los tokens que
// usa cada respuesta (modulos/nexus/tarifa.js). Los créditos que alguien ya compró se siguen usando primero.
const PAQUETES_IA = [];
// Destacar una publicación (aparece arriba en el inicio, marcada como "Promocionado")
const IMPULSO = { horas: 24, monedas: 50 };   // compatibilidad: "impulso:<id>" = 1 día Estándar
const plan = id => PLANES.find(p => p.id === id) || null;
// Avanzado vende GB: solo se ofrece mientras las subidas funcionan y da más que Premium (no se vende lo que no funciona)
function vendible(p) {
    if (!p.avanzado) return true;
    const A = require('../modulos/archivos'), gb = A.avanzadoGb();
    return A.disponibilidad().subidas && Number.isInteger(gb) && gb > A.premiumGb();
}
const planesVenta = () => PLANES.filter(vendible);
const Vigencias = require('../modulos/vigenciasPremium');
const Recargo = require('../modulos/recargo');
// Lurveta Business (planes de pago de un espacio): carga diferida, solo lo usa el producto business:
const Biz = () => ({ B: require('../modulos/business'), E: require('../modulos/businessEquipos'), P: require('../modulos/businessPlanes') });
// Premium dado desde el panel admin (cortesía, soporte): mismos beneficios, sin precio
const nombrePlan = id => plan(id)?.nombre || (id === 'cortesia' ? 'Premium (cortesía)' : 'Premium');
const paqueteIA = id => PAQUETES_IA.find(p => p.id === id) || null;
const r2 = n => Math.round(n * 100) / 100;
/** Texto externo (usuario de una referencia, ids) en una línea de log: sin saltos de línea que falseen entradas. */
const enLog = (v, max = 120) => String(v ?? '').replace(/[\r\n\u2028\u2029]/g, '').slice(0, max);
const VALE_SI = 5 * 60e3;     // cuánto vale el sí a una pregunta antes de cobrar
const SIN_HORA = 24 * 3600e3; // una página abierta desde antes no dice a qué hora se abrió: se mira el último día
const TOQUE = 2e3;            // dos toques seguidos en pagar: el segundo no confirma un precio que apenas se está mostrando
const RECIENTE = 10 * 60e3;   // quien acaba de recibir algo confirma antes de pagarlo otra vez, aunque la pantalla sea nueva
const haceDe = ms => { const m = Math.floor(ms / 60e3), n = (k, x) => `hace ${k} ${x}${k === 1 ? '' : 's'}`; return m < 1 ? 'hace un momento' : m < 60 ? n(m, 'minuto') : m < 48 * 60 ? n(Math.floor(m / 60), 'hora') : n(Math.floor(m / 1440), 'día'); };
const SOLO_UC = ['ia', 'impulso'];   // productos que solo se pagan con Lurs

/** Producto → descripción interna (null si no existe). */
function parsear(producto) {
    const s = String(producto || '');
    let m;
    if ((m = /^monedas:(p\d+)$/.exec(s)) && L.paquete(m[1])) return { tipo: 'monedas', paquete: L.paquete(m[1]), id: s };
    if ((m = /^acceso:([a-f\d]{24})$/i.exec(s))) return { tipo: 'acceso', juegoId: m[1].toLowerCase(), id: s };
    if ((m = /^plan:(\w+)$/.exec(s)) && plan(m[1])) return { tipo: 'plan', plan: plan(m[1]), id: s };
    if ((m = /^ia:(\w+)$/.exec(s)) && paqueteIA(m[1])) return { tipo: 'ia', paquete: paqueteIA(m[1]), id: s };
    // Plan Business de un espacio: business:<espacio>:<plan>. El precio lo fija el servidor al cotizar (validarCompra).
    if ((m = /^business:(ws_[a-f\d]{24}):([a-z0-9][a-z0-9-]{2,29})$/.exec(s))) return { tipo: 'business', wsId: m[1], planId: m[2], id: s };
    // Promoción: impulso:<id> (1 día Estándar), impulso:<id>:<días>:<nivel>
    // o impulso:<id>:<días>:uc<monto> (inversión libre: más Lurs por día, más peso)
    if ((m = /^impulso:([a-f\d]{24})(?::(\d{1,2}):(estandar|plus|max|uc\d{1,9}))?$/i.exec(s))) {
        const dias = m[2] ? Number(m[2]) : 1, sel = (m[3] || 'estandar').toLowerCase();
        const monedas = sel.startsWith('uc') ? Ranking.montoPromoValido(dias, Number(sel.slice(2))) : Ranking.precioPromo(dias, sel);
        if (!monedas) return null;
        const nivel = sel.startsWith('uc') ? Ranking.nivelDeUCDia(monedas / dias) : sel;
        return { tipo: 'impulso', juegoId: m[1].toLowerCase(), dias, nivel, monedas, ucDia: Ranking.ucDiaEquivalente(monedas, dias), id: s };
    }
    return null;
}
/** Precio en Lurs (null si ese producto no se puede pagar con Lurs). */
function precioUC(p) {
    if (p.tipo === 'acceso') return Math.round(1 / L.MONEDA_USD);
    if (p.tipo === 'plan') return p.plan.monedas;
    if (p.tipo === 'ia') return p.paquete.monedas;
    if (p.tipo === 'impulso') return p.monedas;
    return null;   // los paquetes de Lurs se compran con dinero
}
/** Lo que se aceptó cobrar por PayPal: en un plan, el precio que regía cuando se creó la orden. */
const validosPayPal = (p, creada) => (p.tipo === 'plan' ? Precios.posibles(p.plan.id, Date.parse(creada || '') || Date.now()) : precioUsd(p, 'paypal'));
const usdOrden = (p, creada) => [].concat(validosPayPal(p, creada))[0];
/** ¿La persona vio otro precio? Quien tenía la tienda abierta cuando cambió no paga uno distinto del que leyó. → el error, o null */
const cambioPrecio = (p, visto, enLurs) => { const v = Number(visto), hoy = p?.tipo === 'plan' ? (enLurs ? p.plan.monedas : p.plan.usd) : null; return hoy == null || visto == null || !Number.isFinite(v) || Math.abs(v - hoy) < 0.005 ? null : Object.assign(new Error('El precio de este plan cambió y no se te cobró nada ahora. Recarga la página para verlo antes de pagar.'), { status: 409, code: 'PRECIO_CAMBIO' }); };
const enPrecio = (n, moneda) => (moneda === 'lurs' ? `${n.toLocaleString('es-CO')} Lurs` : `US$${n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
/** Precio en USD al pagar con dinero: paquetes y Business suman la comisión de la pasarela (la paga el cliente). */
function precioUsd(p, metodo) {
    const neto = p.tipo === 'monedas' ? p.paquete.usd : p.tipo === 'acceso' ? 1 : p.tipo === 'plan' ? p.plan.usd
        : p.tipo === 'business' ? p.usd   // fijado por la cotización del servidor
        : r2((precioUC(p) || 0) * L.MONEDA_USD);
    return Recargo.aplica(p.tipo) ? Recargo.total(neto, metodo) : neto;
}
const descripcion = p => p.tipo === 'monedas' ? `${p.paquete.monedas} Lurs` : p.tipo === 'acceso' ? 'Acceso directo Lurveta'
    : p.tipo === 'plan' ? `${p.plan.nombre} Lurveta` : p.tipo === 'business' ? `Lurveta Business · ${p.nombre || p.planId}` : p.tipo === 'ia' ? `${p.paquete.mensajes} mensajes de Nexa` : `Promocionar publicación ${p.dias} día${p.dias > 1 ? 's' : ''} (${p.monedas} Lurs)`;

function registrar(app, deps) {
    const { verificarToken, Usuario, LiveTx, Notificacion, paypal, acceso, logger, apiUrlSelf, Juego } = deps;
    const limpiarCache = deps.limpiarCache;
    let alRevertirCompra = deps.alRevertirCompra || null;   // lo conecta rutas/academy.js (se registra después)
    const avisar = (destinatario, itemTitle, mensaje) => Notificacion?.create?.({ destinatario, tipo: 'sistema', emisor: 'Lurveta', itemTitle, mensaje, leida: false, fecha: new Date() }).catch(() => {});
    const olvidarPerfil = deps.olvidarPerfil || (() => {});
    const mp = deps.mp || MP.crear();
    // Producción sin firma del webhook: no se corta (los pagos pendientes dejarían de entregarse), pero tampoco pasa en silencio
    const produccion = (deps.env || process.env).NODE_ENV === 'production';
    if (mp.configurado() && !mp.webhookConfigurado()) logger[produccion ? 'error' : 'warn'](`[pagos] ${produccion ? 'PRODUCCIÓN SIN FIRMA DE WEBHOOK: ' : ''}configura MERCADOPAGO_WEBHOOK_SECRET para exigir la firma del webhook (docs/mercadopago-webhook.md).`);
    let avisoSinFirma = 0, avisoObservar = 0;
    const ok = (res, d) => res.json({ success: true, ...d });
    const err = (res, code, error, extra) => res.status(code).json({ success: false, error, ...extra });

    // Credenciales de Mercado Pago verificadas al arrancar (como PayPal)
    const revisarMP = () => mp.verificar().then(e => {
        if (e.ok) logger.info(`[pagos] Mercado Pago verificado (${e.sitio}, ${e.moneda}${e.prueba ? ', MODO PRUEBA' : ''}) ✓ · US$1 = ${mp.tasa()} ${e.moneda}${mp.tasaConfigurada() ? '' : ' (tasa de respaldo: define MERCADOPAGO_TASA_USD)'}`);
        else if (e.motivo === 'sin_configurar') logger.info('[pagos] Mercado Pago sin configurar');
        else logger.error(`[pagos] MERCADO PAGO DESACTIVADO — ${e.detalle}`);
    }).catch(() => {});
    revisarMP();
    setInterval(() => { if (mp.configurado() && !mp.activo()) revisarMP(); }, 10 * 60000).unref();

    let antesDePagar = null;   // lo pone rutas/compras.js: nadie paga dos veces el mismo plan
    const metodos = () => ({
        tarjeta: mp.activo() ? 'mercadopago' : (paypal.activo() ? 'paypal' : null),
        paypal: paypal.activo(),
        mercadopago: mp.activo() ? { publicKey: mp.publicKey(), moneda: mp.estado().moneda, tasa: mp.tasa() } : null,
        ventana: !!antesDePagar && mp.activo() && process.env.TIENDA_PSE === '1',   // PSE y saldo de Mercado Pago: su página, con vuelta a Lurveta (rutas/compras.js)
    });

    // ── Un plan no se paga dos veces en el mismo intento ────────────────────
    // Si después de abrir la ventana de pago la cuenta ya pagó ese mismo plan por otro lado, la ventana no se cobra: ahí no hay a quién
    // preguntarle. En las pantallas de Lurveta sí se pregunta (`preguntar`, más abajo).
    let alPagarPlan = null, inicioCompra = null, dudasVentana = null;   // los pone rutas/compras.js
    const otroPago = (usuario, planId, desde, ref = '') => LiveTx.findOne({ tipo: 'plan', usuario, planId, destinatario: { $in: ['', null] }, estado: { $ne: 'revertida' }, fecha: { $gt: new Date(desde) }, ref: { $ne: ref } }).select('ref fecha').lean();
    const yaPagada = async (usuario, p, desde) => p?.tipo === 'plan' && !!desde && !!(await otroPago(usuario, p.plan.id, desde));
    async function noRepetir(usuario, p, desde) {
        if (await yaPagada(usuario, p, desde)) throw Object.assign(new Error('Este plan ya quedó pagado y está activo. No se te cobró otra vez. Para sumar más días, abre los planes de nuevo.'), { status: 409, code: 'YA_PAGADA' });
    }
    /** Dos pagos del mismo intento, los dos cobrados: se entregan los dos, queda anotado para el panel y nada se devuelve solo. */
    async function anotarDoble(usuario, planId, ref, desde) {
        const otro = desde && await otroPago(usuario, planId, desde, ref);
        if (!otro) return;
        await LiveTx.updateOne({ ref }, { $set: { dobleDe: otro.ref } });
        require('../modulos/shield/auditoria').evento('pago: el mismo plan pagado dos veces', usuario, '', `${planId} · ${enLog(ref)} y ${enLog(otro.ref)} · revisar devolución`, 409);
        logger.error(`[tienda] @${enLog(usuario)}: ${enLog(planId)} pagado dos veces (${enLog(ref)} y ${enLog(otro.ref)}); revisar devolución`);
    }

    // ── Entrega (idempotente por ref) ───────────────────────────────────────
    async function entregar(usuario, p, { ref, captureId = '', metodo, usd, neto, para = '', desde = null }) {
        if (p.tipo === 'business') return entregarBusiness(usuario, p, { ref, captureId, metodo, usd, neto });
        if (p.tipo === 'monedas') {
            // Con un pase vigente cada paquete trae un 10% extra
            const yo = await Usuario.findOne({ usuario }).select('planHasta').lean();
            const bono = Derechos.premium(yo) ? REPARTO.bonoPaquete(p.paquete.monedas, p.paquete.usd, BONO_PAQUETE) : 0;
            const e = await UC.entregarUnaVez(LiveTx, { tipo: 'compra', usuario, monedas: p.paquete.monedas + bono, bonoMonedas: bono, usd, ref, captureId, metodo, estado: 'completada' },
                doc => Usuario.updateOne({ usuario, ...UC.filtroCompra(ref) }, { $inc: { monedas: doc.monedas }, $push: UC.pushCompra(ref) }));
            const u = await Usuario.findOne({ usuario }).select('monedas').lean();
            if (e.repetida) return { monedas: u?.monedas || 0, repetida: true };
            const total = e.doc.monedas, b = e.doc.bonoMonedas || 0;   // los del registro (un reintento no recalcula el bono)
            logger.info(`[tienda] @${enLog(usuario)}: +${total} Lurs${b ? ` (incluye ${b} de bono Premium)` : ''} (${enLog(metodo)}, US$${usd})`);
            avisar(usuario, 'Compra', `🪙 ¡Has adquirido ${total.toLocaleString('es-CO')} Lurs!${b ? ` (incluye ${b} extra por ser Premium)` : ''} Úsalos en lives, Nexa, Premium o para destacar tus publicaciones.`);
            return { monedas: u?.monedas || 0, acreditadas: total, bono: b };
        }
        if (p.tipo === 'acceso') {
            const via = { paypal: 'tarjeta_paypal', tarjeta_mp: 'tarjeta_mp', upcoins: 'monedas' }[metodo] || 'tarjeta_mp';
            return acceso.entregarPagado({ usuario, juegoId: p.juegoId, ref, captureId, via, metodo });
        }
        if (p.tipo === 'ia') {
            const e = await UC.entregarUnaVez(LiveTx, { tipo: 'compra', usuario, monedas: p.paquete.monedas, usd, ref, captureId, metodo, planId: p.id, estado: 'completada' },
                () => Usuario.updateOne({ usuario, ...UC.filtroCompra(ref) }, { $inc: { iaCreditos: p.paquete.mensajes }, $push: UC.pushCompra(ref) }));
            if (e.repetida) return { repetida: true };
            const u = await Usuario.findOne({ usuario }).select('iaCreditos').lean();
            avisar(usuario, 'Compra', `🧠 Desbloqueaste ${p.paquete.mensajes} mensajes extra de Nexa.`);
            return { iaCreditos: u?.iaCreditos || 0, mensajes: p.paquete.mensajes };
        }
        if (p.tipo === 'impulso') {
            // Suma los días desde el final de la promoción vigente (o desde ahora) y deja el nivel
            // pagado: si subes de nivel, el tiempo que quedaba también pasa al nivel nuevo.
            // Lurs por día de la campaña: promedio ponderado entre lo que quedaba y lo nuevo
            const restaDias = { $divide: [{ $max: [0, { $subtract: [{ $ifNull: ['$destacadoHasta', '$$NOW'] }, '$$NOW'] }] }, 864e5] };
            const e = await UC.entregarUnaVez(LiveTx, { tipo: 'compra', usuario, monedas: p.monedas, usd, ref, captureId, metodo, juegoId: p.juegoId, planId: p.id, estado: 'completada' },
                () => Juego.updateOne({ _id: p.juegoId, ...UC.filtroCompra(ref) }, [{ $set: {
                    promoUCDia: { $divide: [{ $add: [{ $multiply: [restaDias, { $ifNull: ['$promoUCDia', 0] }] }, p.ucDia * p.dias] }, { $add: [restaDias, p.dias] }] },
                    destacadoHasta: { $add: [{ $max: ['$$NOW', { $ifNull: ['$destacadoHasta', '$$NOW'] }] }, p.dias * 24 * 3600e3] },
                    comprasAplicadas: UC.marcaCompra(ref),
                } }], { updatePipeline: true }));
            if (e.repetida) return { repetida: true };
            const j = await Juego.findById(p.juegoId).select('title destacadoHasta promoUCDia').lean();
            if (j) await Juego.updateOne({ _id: p.juegoId }, { $set: { promoNivel: Ranking.nivelDeUCDia(j.promoUCDia) } });
            limpiarCache?.();
            const peso = Math.round(Ranking.pesoDeUCDia(j?.promoUCDia || p.ucDia) * 100);
            avisar(usuario, 'Compra', `🚀 "${String(j?.title || 'Tu publicación').slice(0, 60)}" está promocionada hasta el ${new Date(j?.destacadoHasta).toLocaleString('es-CO')}: la promoción pesa el ${peso} % de su posición, con más fuerza para quienes les gusta ese tipo de contenido.`);
            return { destacadoHasta: j?.destacadoHasta, promoUCDia: j?.promoUCDia, peso, dias: p.dias };
        }
        // Premium: suma días desde el vencimiento actual (o desde ahora si ya venció).
        // Lurs de regalo solo si se pagó con dinero (pagado con Lurs no regala Lurs).
        const conUC = metodo === 'upcoins';
        const regalo = conUC ? 0 : (p.plan.monedasRegalo || 0);
        const monedasPagadas = conUC ? p.plan.monedas : 0;
        const fondo = 0;   // F3: el fondo Premium dejó de existir (Términos v8.6); paseFondoUsd queda solo como histórico
        const quien = para || usuario;   // Premium regalado: lo recibe `para`, lo paga `usuario`
        // Academy solo si lo pagado cubre el precio vigente: un pago de Mercado Pago iniciado con el catálogo
        // anterior (US$4,99 / US$39,99) y aprobado después recibe lo que compró, sin Academy.
        const conAcademy = !!p.plan.academy && usd + 0.005 >= (p.plan.academyDesde ?? Precios.minimo(p.plan.id));
        const conAvanzado = !!p.plan.avanzado && usd + 0.005 >= Precios.minimo(p.plan.id);   // pagado con el precio anterior también es Avanzado
        const e = await UC.entregarUnaVez(LiveTx, { tipo: 'plan', usuario, destinatario: para, monedas: monedasPagadas, bonoMonedas: regalo, creadorUsd: fondo, plataformaUsd: Math.max(0, usd - fondo), usd, planId: p.plan.id, planDias: p.plan.dias, planAcademy: conAcademy, planAvanzado: conAvanzado, ref, captureId, metodo, estado: 'completada' },
            doc => Usuario.updateOne({ usuario: doc.destinatario || doc.usuario, ...UC.filtroCompra(ref) }, [{ $set: {
                planId: p.plan.id,
                planHasta: { $add: [{ $max: ['$$NOW', { $ifNull: ['$planHasta', '$$NOW'] }] }, p.plan.dias * 864e5] },
                planAvisadoHasta: null,
                // Academy: suma los días de este plan (mensual o anual) a su propio vencimiento, no al de Premium:
                // los días de un semanal, antes o después, alargan Premium pero no Academy.
                ...(conAcademy ? { academyHasta: { $add: [{ $max: ['$$NOW', { $ifNull: ['$academyHasta', '$$NOW'] }] }, p.plan.dias * 864e5] } } : {}),
                ...(conAvanzado ? { avanzadoHasta: { $add: [{ $max: ['$$NOW', { $ifNull: ['$avanzadoHasta', '$$NOW'] }] }, p.plan.dias * 864e5] } } : {}),
                monedas: { $add: [{ $ifNull: ['$monedas', 0] }, doc.bonoMonedas || 0] },
                ...(doc.bonoMonedas > 0 ? { ucPromo: { $add: [{ $ifNull: ['$ucPromo', 0] }, doc.bonoMonedas] } } : {}),   // regalo: nunca dinero para un creador
                comprasAplicadas: UC.marcaCompra(ref),
            } }], { updatePipeline: true }));
        if (!para && !e.repetida) {
            if (!conUC) await anotarDoble(usuario, p.plan.id, ref, desde).catch(x => logger.error(`[tienda] ${enLog(ref)}: no se pudo revisar si es un pago doble (${x.message})`));
            alPagarPlan?.(usuario, p.id);   // cierra la ventana de pago que hubiera quedado abierta para este mismo plan
        }
        const u = await Usuario.findOne({ usuario: quien }).select('planId planHasta monedas').lean();
        if (e.repetida) return { plan: u?.planId, hasta: u?.planHasta, monedas: u?.monedas || 0, repetida: true };
        olvidarPerfil(quien);   // la insignia ⭐ del chat aparece al instante
        // Más visibilidad: sus publicaciones suben en el inicio mientras dure Premium
        if (Juego && u?.planHasta) { Juego.updateMany({ usuario: quien }, { $set: { impulsoHasta: u.planHasta } }).then(() => limpiarCache?.()).catch(() => {}); }
        logger.info(`[tienda] @${enLog(quien)}: ${p.plan.nombre} (${enLog(metodo)}${para ? `, regalo de @${enLog(usuario)}` : ''}) +${regalo} Lurs de regalo → vence ${u?.planHasta?.toISOString?.().slice(0, 10)}`);
        if (para) {
            avisar(para, 'Premium', `🎁 ¡@${usuario} te regaló ${p.plan.nombre}! Activo hasta el ${new Date(u?.planHasta).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })}: ${usoDe(p.plan.id)}, y más visibilidad.`);
            avisar(usuario, 'Compra', `🎁 Regalaste ${p.plan.nombre} a @${para}. Ya le avisamos.`);
            return { plan: u?.planId, hasta: u?.planHasta, para, monedasRegalo: 0 };
        }
        avisar(usuario, 'Premium', `⭐ ¡Has desbloqueado ${p.plan.nombre}! Activo hasta el ${new Date(u?.planHasta).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })}: ${usoDe(p.plan.id)}, y más visibilidad.${regalo ? ` Además recibiste ${regalo.toLocaleString('es-CO')} Lurs de regalo.` : ''}`);
        return { plan: u?.planId, hasta: u?.planHasta, monedas: u?.monedas || 0, monedasRegalo: regalo };
    }

    async function revertirPlan(tx, motivo, sancionar) {
        const usuario = tx.destinatario || tx.usuario, marca = 'plan:' + tx.ref;
        // El reembolso queda pendiente hasta completar la actualización del titular.
        await LiveTx.updateOne({ _id: tx._id, estado: { $ne: 'revertida' } }, { $set: { reversionPendiente: true, motivoReversion: motivo, sancionarReversion: !!sancionar } });
        if (!Vigencias.datos(tx)) throw new Error('Plan histórico desconocido: requiere conciliación');
        let aplicado = false;
        for (let intento = 0; intento < 8; intento++) {
            const u = await Usuario.findOne({ usuario }).select('planId planHasta academyHasta avanzadoHasta +planesRevertidos').lean();
            if (!u) throw new Error('Titular del plan no encontrado');
            if ((u.planesRevertidos || []).includes(marca)) { aplicado = true; break; }
            const filas = await LiveTx.find({ tipo: 'plan', estado: { $ne: 'revertida' }, acreditada: { $ne: false }, $or: [{ destinatario: usuario }, { usuario, destinatario: { $in: ['', null] } }] }).lean();
            const validas = filas.filter(f => !(u.planesRevertidos || []).includes('plan:' + f.ref));
            // No restar un beneficio que nunca se acreditó.
            if (!validas.some(f => f.ref === tx.ref)) {
                if (tx.acreditada === false) throw new Error('Plan pendiente de acreditar: requiere conciliación');
                throw new Error('Plan original no encontrado en el historial');
            }
            const v = Vigencias.recalcular(validas, tx.ref, u);
            const r = await Usuario.updateOne({ _id: u._id, planHasta: u.planHasta || null, academyHasta: u.academyHasta || null, avanzadoHasta: u.avanzadoHasta || null, planId: u.planId || '', planesRevertidos: { $ne: marca } }, [{ $set: {
                planHasta: v.planHasta, academyHasta: v.academyHasta, avanzadoHasta: v.avanzadoHasta, planId: v.planId || '',
                monedas: { $max: [0, { $subtract: [{ $ifNull: ['$monedas', 0] }, tx.bonoMonedas || 0] }] },
                ...(tx.bonoMonedas > 0 ? { ucPromo: { $max: [0, { $subtract: [{ $ifNull: ['$ucPromo', 0] }, tx.bonoMonedas] }] } } : {}),   // el regalo se va con su marca: no se la deja a los Lurs comprados
                paseFondoUsd: { $max: [0, { $subtract: [{ $ifNull: ['$paseFondoUsd', 0] }, tx.creadorUsd || 0] }] },
                planesRevertidos: { $concatArrays: [{ $ifNull: ['$planesRevertidos', []] }, [marca]] }
            } }], { updatePipeline: true });
            if (r.matchedCount) { aplicado = true; break; }
        }
        if (!aplicado) throw new Error('Vigencias cambiaron durante la conciliación; reintenta');
        const u = await Usuario.findOne({ usuario }).select('planHasta').lean();
        if (Juego) await Juego.updateMany({ usuario }, { $set: { impulsoHasta: u?.planHasta || null } });
        olvidarPerfil(usuario); limpiarCache?.();
        if (sancionar) await Usuario.updateOne({ usuario: tx.usuario }, { $set: { listaNegraAdmin: true, notasAdmin: `Contracargo (${motivo}) de plan`, fechaListaNegra: new Date() } });
        const fin = await LiveTx.updateOne({ _id: tx._id, estado: { $ne: 'revertida' } }, { $set: { estado: 'revertida', reversionPendiente: false } });
        if (fin.modifiedCount && !sancionar) avisar(tx.usuario, 'Devolución', `↩️ Se devolvió tu pago de ${nombrePlan(tx.planId)}. Los días que compraste con él${tx.bonoMonedas > 0 ? ` y los ${tx.bonoMonedas.toLocaleString('es-CO')} Lurs de regalo` : ''} ya no están en tu cuenta.`);
        return true;
    }

    /**
     * Plan Business pagado: la suscripción del espacio se activa o extiende una sola vez por pago (ref en LiveTx y
     * en la propia suscripción, dentro de una transacción con el cerco del espacio). Un rechazo de negocio (espacio
     * eliminado, plan sin precio) es definitivo: queda registrado sin acreditar para conciliar y no se reintenta.
     */
    async function entregarBusiness(usuario, p, { ref, captureId, metodo, usd, neto }) {
        const { B, P } = Biz();
        let e;
        try {
            e = await UC.entregarUnaVez(LiveTx, { tipo: 'business', usuario, monedas: 0, usd, planId: p.id, ref, captureId, metodo, estado: 'completada' },
                // La suscripción cuenta el precio del plan (neto): la comisión de la pasarela no se convierte en tiempo al cambiar de plan
                () => P.aplicarPago(p.wsId, { planId: p.planId, ref, usd: neto > 0 ? neto : usd, por: '@' + usuario }));
        } catch (x) {
            if (!(x instanceof B.ErrorNegocio)) throw x;
            const incidencia = 'El pago se aprobó, pero el plan ya no se puede activar en ese espacio. Escríbenos a soporte para el reembolso.';
            // Queda en el registro (sin acreditar, con la incidencia) para conciliar; se avisa una sola vez
            const r = await LiveTx.updateOne({ ref, incidencia: { $exists: false } }, { $set: { incidencia: `${x.code}: ${x.message}`.slice(0, 200) } });
            if (r.modifiedCount) {
                logger.error(`[tienda] Business ${enLog(ref)} (@${enLog(usuario)}, ${enLog(p.id)}): pago aprobado sin activar (${x.code}); requiere reembolso`);
                avisar(usuario, 'Business', `⚠️ ${incidencia}`);
            }
            return { business: null, incidencia };
        }
        const base = { espacio: p.wsId, plan: p.planId };
        if (e.repetida || e.r?.repetida) return { business: base, repetida: true };   // la otra vía (respuesta o webhook) ya lo entregó
        const r = e.r;
        logger.info(`[tienda] @${enLog(usuario)}: Business ${enLog(p.planId)} para ${enLog(p.wsId)} (${enLog(metodo)}, US$${Number(usd)}) → vence ${new Date(r.hasta).toISOString().slice(0, 10)}`);
        avisar(usuario, 'Business', `💼 ¡Plan Business activado! Tu espacio tiene el plan «${p.nombre || p.planId}» hasta el ${new Date(r.hasta).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })}. Sin renovación automática.`);
        return { business: { ...base, hasta: r.hasta, renovacion: r.tipo === 'renovacion' } };
    }

    /** Reembolso o contracargo de un plan Business: retira el tiempo que compró ese pago (recuperarPlanes lo reintenta). */
    async function revertirBusiness(tx, motivo, sancionar) {
        await LiveTx.updateOne({ _id: tx._id, estado: { $ne: 'revertida' } }, { $set: { reversionPendiente: true, motivoReversion: motivo, sancionarReversion: !!sancionar } });
        const p = parsear(tx.planId);
        if (p?.tipo !== 'business') throw new Error('Pago Business desconocido: requiere conciliación');
        const { B, P } = Biz();
        try { await P.revertirPago(p.wsId, tx.ref, { motivo }); }
        catch (e) {   // espacio eliminado: no queda tiempo que retirar, pero el historial retenido registra el reembolso
            if (!(e instanceof B.ErrorNegocio && e.code === 'NO_ENCONTRADO')) throw e;
            if (tx.acreditada !== false) await P.reembolsoSinEspacio(p.wsId, tx.ref, { usd: tx.usd, planId: p.planId, motivo });
        }
        const fin = await LiveTx.updateOne({ _id: tx._id, estado: { $ne: 'revertida' } }, { $set: { estado: 'revertida', reversionPendiente: false } });
        if (fin.modifiedCount && !sancionar) avisar(tx.usuario, 'Devolución', '↩️ Se devolvió el pago de tu plan Business. El tiempo que compraste con él ya no está en tu espacio.');
        if (sancionar) await Usuario.updateOne({ usuario: tx.usuario }, { $set: { listaNegraAdmin: true, notasAdmin: `Contracargo (${motivo}) de plan Business`, fechaListaNegra: new Date() } });
        logger.warn(`[tienda] ${enLog(motivo)}: plan Business de @${enLog(tx.usuario)} revertido (${enLog(tx.captureId)})`);
        return true;
    }

    /** Paquete de Lurs reembolsado: recuperable si el proceso cae a medias (UC.revertirCompra; recuperarPlanes lo reintenta). */
    async function revertirCompra(tx, motivo, sancionar) {
        // Lurveta Academy: cursos pagados con esos Lurs pasan a revisión
        // F3 antifraude: con la bandera, también los contracargos de Mercado Pago revierten lo que esos Lurs abonaron a creadores
        const fin = await UC.revertirCompra(Usuario, LiveTx, tx, { motivo, sancionar, cascada: Antifraude.activo() || !String(tx.captureId).startsWith('mp:'),
            despues: () => alRevertirCompra?.(tx).catch(e => logger.error(`[tienda] academy al revertir: ${e.message}`)) });
        if (fin.primera && !sancionar) avisar(tx.usuario, 'Devolución', `↩️ Se devolvió tu pago de ${(tx.monedas || 0).toLocaleString('es-CO')} Lurs. Ya no están en tu cuenta.`);
        logger.warn(`[tienda] ${enLog(motivo)}: compra de @${enLog(tx.usuario)} revertida (${enLog(tx.captureId)})`);
        return true;
    }

    /** Anula una compra reembolsada o con contracargo (Mercado Pago o PayPal). */
    async function revertir(captureId, motivo, sancionar = true) {
        const bizTx = await LiveTx.findOne({ captureId, tipo: 'business', estado: { $ne: 'revertida' } }).lean();
        if (bizTx) return revertirBusiness(bizTx, motivo, sancionar);
        const planTx = await LiveTx.findOne({ captureId, tipo: 'plan', estado: { $ne: 'revertida' } }).lean();
        if (planTx) return revertirPlan(planTx, motivo, sancionar);
        const acceso = await UC.ledger.cambiarEstado(Usuario, LiveTx, { captureId, tipo: 'acceso', $or: [{ estado: { $in: ['retenida', 'liberada'] } }, { estado: 'revertida', creadorEstado: { $exists: true } }] }, 'revertida');
        const tx = acceso || await LiveTx.findOne({ captureId, tipo: 'compra', estado: { $ne: 'revertida' } }).lean();
        if (!tx) return false;
        if (tx.tipo === 'compra') return revertirCompra(tx, motivo, sancionar);
        if (tx.tipo === 'acceso') {
            await mongoose.connection.collection('accesos_directos').deleteOne({ usuario: tx.usuario, juegoId: tx.juegoId }).catch(() => {});
        }
        if (sancionar) await Usuario.updateOne({ usuario: tx.usuario }, { $set: { listaNegraAdmin: true, notasAdmin: `Contracargo (${motivo}) de ${tx.tipo}`, fechaListaNegra: new Date() } });
        logger.warn(`[tienda] ${motivo}: ${tx.tipo} de @${tx.usuario} revertido (${captureId})`);
        return true;
    }

    /** Solo el propietario (plan.gestionar) compra para su espacio; el precio sale del plan del panel admin. */
    async function cotizarBusiness(usuario, p) {
        const { B, E, P } = Biz();
        const u = await Usuario.findOne({ usuario }).select('_id usuario').lean();
        if (!u) throw new B.ErrorNegocio(404, 'NO_ENCONTRADO', 'Cuenta no encontrada');
        const ctx = await E.contexto(p.wsId, u);
        E.exigir(ctx, 'plan.gestionar');
        const c = await P.cotizar(ctx.w, p.planId);
        return Object.assign(p, { usd: c.usd, nombre: c.plan.nombre, periodo: c.periodo });
    }
    async function validarCompra(usuario, p, metodo) {
        if (!p) return 'Producto no válido';
        if (SOLO_UC.includes(p.tipo) && metodo !== 'upcoins') return 'Esto se paga con Lurs';
        if (p.tipo === 'monedas' && metodo === 'upcoins') return 'Los paquetes de Lurs se compran con tarjeta o PayPal';
        if (p.tipo === 'plan' && !vendible(p.plan)) return 'Avanzado aún no está a la venta: el alojamiento de archivos no está activo';
        if (p.tipo === 'impulso') {
            const j = await Juego.findById(p.juegoId).select('usuario status').lean();
            if (!j || j.usuario !== usuario) return 'Solo puedes destacar tus propias publicaciones';
            if (j.status !== 'aprobado') return 'La publicación debe estar aprobada para destacarla';
            // Si ya tiene una promoción vigente, la nueva se suma: los Lurs por día quedan en el
            // promedio ponderado de las dos (nunca se pierde lo pagado)
        }
        if (p.tipo === 'business') {
            if (metodo !== 'tarjeta_mp') return 'Los planes Business se pagan con tarjeta (Mercado Pago)';
            try { await cotizarBusiness(usuario, p); } catch (e) { if (e instanceof Biz().B.ErrorNegocio) return e.message; throw e; }
        }
        // Ya no se vende acceso directo por publicación: saltar la espera es de Premium
        if (p.tipo === 'acceso') return 'El acceso directo por publicación ya no se vende. Con Premium te saltas la espera en todas las publicaciones.';
        return null;
    }

    // ── Catálogo ────────────────────────────────────────────────────────────
    app.get('/tienda/catalogo', (req, res) => {
        const m = metodos();
        ok(res, {
            ahora: Date.now(),   // la web calcula con esto a qué hora abrió cada pantalla de pago, sin el reloj del celular
            planes: planesVenta(), beneficios: beneficios(), nexaPremium: nexaPublico(), nexaTarifa: require('../modulos/nexus/tarifa').publico(), bonoPaquete: BONO_PAQUETE, reparto: REPARTO.publico(), paquetes: L.PAQUETES.map(p => ({ ...p, bonoPase: REPARTO.bonoPaquete(p.monedas, p.usd, BONO_PAQUETE), total: { paypal: Recargo.total(p.usd, 'paypal'), tarjeta_mp: Recargo.total(p.usd, 'tarjeta_mp') } })), recargo: Recargo.publico(), acceso: { usd: 1, monedas: Math.round(1 / L.MONEDA_USD) }, ia: PAQUETES_IA, impulso: { ...IMPULSO, dias: Ranking.PROMO_DIAS, niveles: Ranking.PROMO_NIVELES.map(({ id, nombre, peso }) => ({ id, nombre, peso })), precios: Ranking.tablaPrecios(), pesoMax: Ranking.PROMO_PESO_MAX }, monedaUsd: L.MONEDA_USD,
            metodos: m,
            pagos: m.tarjeta ? 'ok' : (paypal.estado().motivo === 'credenciales_invalidas' || mp.estado().motivo === 'credenciales_invalidas' ? 'credenciales_invalidas' : 'sin_configurar'),
            // Precios en moneda local para la tarjeta (Mercado Pago)
            local: m.mercadopago ? Object.fromEntries([
                ...L.PAQUETES.map(p => [`monedas:${p.id}`, mp.montoLocal(Recargo.total(p.usd, 'tarjeta_mp'))]),
                ...PLANES.map(p => [`plan:${p.id}`, mp.montoLocal(p.usd)]),
                ['acceso', mp.montoLocal(1)],
            ]) : null,
        });
    });

    // ── Cotización de un plan Business (el checkout muestra el precio que el servidor cobrará) ──
    app.get('/tienda/cotizar', verificarToken, async (req, res) => {
        try {
            const p = parsear(req.query.producto);
            if (p?.tipo !== 'business') return err(res, 400, 'Producto no válido');
            const problema = await validarCompra(req.usuario, p, 'tarjeta_mp');
            if (problema) return err(res, 409, problema);
            const usd = precioUsd(p, 'tarjeta_mp');
            ok(res, { producto: p.id, nombre: p.nombre, periodo: p.periodo, usd, neto: p.usd, recargo: r2(usd - p.usd), local: mp.activo() ? mp.montoLocal(usd) : null });
        } catch (e) { logger.error(`[tienda] cotizar: ${e.message}`); err(res, 500, 'No se pudo obtener el precio'); }
    });

    // ── Mi plan ─────────────────────────────────────────────────────────────
    app.get('/tienda/mi-plan', verificarToken, async (req, res) => {
        try {
            const u = await Usuario.findOne({ usuario: req.usuario }).select('planId planHasta academyHasta avanzadoHasta planRecordatorio saldo saldoRetenido monedas solicitudPagoPendiente iaCreditos').lean();
            if (!u) return err(res, 404, 'Usuario no encontrado');
            const activo = Derechos.premium(u);
            const [historial, accesos, conPase] = await Promise.all([
                LiveTx.find({ usuario: req.usuario, tipo: { $in: ['plan', 'acceso', 'compra'] }, metodo: { $ne: 'pase' } }).sort({ fecha: -1 }).limit(25)
                    .select('-_id tipo planId juegoId monedas usd metodo estado fecha').lean(),
                acceso.Acceso.countDocuments({ usuario: req.usuario }),
                activo ? LiveTx.countDocuments({ usuario: req.usuario, metodo: 'pase', fecha: { $gte: new Date(Date.now() - 30 * 864e5) } }) : 0,
            ]);
            const alSubir = await require('../modulos/nexus/bolsa').alSubir(req.usuario, u);
            ok(res, {
                ...(alSubir ? { alSubir } : {}),
                plan: activo ? { id: u.planId, ...plan(u.planId), nombre: nombrePlan(u.planId), hasta: u.planHasta, diasRestantes: Math.ceil((new Date(u.planHasta) - Date.now()) / 864e5) } : null,
                vencido: !activo && u.planHasta ? { id: u.planId, nombre: nombrePlan(u.planId), hasta: u.planHasta } : null,
                academy: { activo: Derechos.academy(u), hasta: u.academyHasta || null },
                avanzado: { activo: Derechos.avanzado(u), hasta: u.avanzadoHasta || null, gb: require('../modulos/archivos').avanzadoGb() },
                recordatorio: u.planRecordatorio !== false,
                saldo: u.saldo || 0, saldoBloqueado: !!u.solicitudPagoPendiente, monedas: u.monedas || 0, upcoins: UC.saldoUC(u), iaCreditos: u.iaCreditos || 0,
                accesosComprados: accesos, descargasConPase30d: conPase,
                historial, planes: planesVenta(), beneficios: beneficios(), nexaPremium: nexaPublico(), metodos: metodos(),
            });
        } catch (e) { logger.error(`[tienda] mi-plan: ${e.message}`); err(res, 500, 'Error al cargar tu plan'); }
    });
    app.put('/tienda/mi-plan/recordatorio', verificarToken, async (req, res) => {
        const activo = req.body?.activo === true;
        await Usuario.updateOne({ usuario: req.usuario }, { $set: { planRecordatorio: activo } }).catch(() => {});
        ok(res, { recordatorio: activo });
    });

    /**
     * Una app o una página de antes no dice qué precio mostró. Si el del plan cambió hace poco, la primera vez no se cobra: se le dice el
     * nuevo, y tocar pagar otra vez es confirmarlo. Se dice una vez al día por cuenta, plan y precio, así que nadie queda sin poder comprar.
     * `precio`: el que se va a cobrar; quien ya empezó a pagar con el anterior no pasa por aquí. `primero`: lo que haya que decirle antes que esto.
     */
    async function avisarPrecio(usuario, p, visto, precio, { moneda = 'usd', local = '', primero } = {}) {
        if (p?.tipo !== 'plan' || (visto != null && Number.isFinite(Number(visto)))) return;
        const antes = Precios.antes(p.plan.id)?.[moneda === 'lurs' ? 'monedas' : 'usd'], clave = `precio:${usuario}:${p.id}:${moneda}:${precio}`, corte = 5 * Limites.HORA;
        if (antes == null || Math.abs(antes - precio) < 0.005) return;
        const dicho = await Limites.leer(clave, Limites.DIA, corte) > 0;
        if (dicho && !(await Limites.leer(clave, TOQUE))) return;
        await primero?.();
        if (!dicho) await Promise.all([Limites.sumar(clave, Limites.DIA, 1, corte), Limites.sumar(clave, TOQUE), Limites.sumar(clave, TOQUE, 1, 0, Date.now() + TOQUE)]);
        throw Object.assign(new Error(`${p.plan.nombre} ahora vale ${enPrecio(precio, moneda)}${local}. Antes valía ${enPrecio(antes, moneda)}. No se te cobró nada. Si estás de acuerdo, toca pagar otra vez.`), { status: 409, code: 'PRECIO_NUEVO' });
    }
    const enLocal = usd => { const m = mp.estado().moneda, n = mp.montoLocal(usd); return n && m && m !== 'USD' ? ` (${n.toLocaleString('es-CO')} ${m === 'COP' ? 'pesos' : m})` : ''; };

    // ── Pagar con saldo o monedas (instantáneo) ─────────────────────────────
    const enCurso = new Map();
    async function pagarInterno(usuario, p, metodo, clave, para = '', visto) {
        const ref = `${metodo}:${usuario}:${clave}`;
        const previa = await LiveTx.findOne({ ref }).select('_id').lean();
        if (previa) return [200, { repetida: true }];
        const problema = await validarCompra(usuario, p, metodo);
        if (problema) return [p.tipo === 'monedas' || problema === 'Esto se paga con Lurs' ? 400 : 409, { error: problema }];
        const cambio = cambioPrecio(p, visto, true); if (cambio) throw cambio;   // junto al costo que se cobra, sin esperas en medio
        const costo = precioUC(p);
        const cobro = await UC.cobrar(Usuario, usuario, costo, { diario: ref });   // comprados primero, luego ganados
        if (!cobro) {
            if (await UC.cobroRepetido(Usuario, LiveTx, usuario, ref)) return [200, { repetida: true }];   // la misma compra ya está en curso
            const motivo = await UC.motivoSinSaldo(Usuario, usuario, costo);
            return [/cuenta no puede/.test(motivo) ? 403 : /retiro pendiente/.test(motivo) ? 409 : 402, { error: motivo }];
        }
        try {
            const entrega = await entregar(usuario, p, { ref, metodo, usd: r2(costo * L.MONEDA_USD), para });
            // «repetida» con un cobro propio abierto = otra petición la entregó entre medias: se devuelve este cobro
            if (entrega.repetida) await UC.deshacerCobro(Usuario, usuario, ref); else await UC.cerrarCobro(Usuario, usuario, ref);
            const u = await Usuario.findOne({ usuario }).select('monedas saldo solicitudPagoPendiente').lean();
            return [200, { ...entrega, cobradoUC: costo, upcoins: UC.saldoUC(u || {}), monedas: Math.floor(UC.saldoUC(u || {}).total) }];
        } catch (e) {
            // No se entregó: el registro a medias (si lo hay) se anula para que no se entregue después, y se devuelve lo cobrado
            await UC.resolverCobro(Usuario, LiveTx, usuario, ref).catch(x => logger.error(`[tienda] cobro ${enLog(ref)} sin resolver (lo reintenta la recuperación): ${x.message}`));
            throw e;
        }
    }
    app.post('/tienda/pagar', verificarToken, async (req, res) => {
        let intento = '';
        try {
            const p = parsear(req.body?.producto);
            // 'saldo' y 'monedas' son nombres antiguos: ahora todo es Lurs (comprados + ganados)
            const metodo = ['saldo', 'monedas', 'upcoins'].includes(req.body?.metodo) ? 'upcoins' : null;
            const clave = String(req.body?.clave || '');
            if (!p) return err(res, 400, 'Producto no válido');
            if (!metodo) return err(res, 400, 'Método no válido');
            if (!/^[A-Za-z0-9_-]{8,64}$/.test(clave)) return err(res, 400, 'Falta la clave del pago');
            // Regalar Premium a otra persona (solo con Lurs)
            let para = '';
            if (req.body?.para) {
                if (p.tipo !== 'plan') return err(res, 400, 'Solo Premium se puede regalar');
                if (!(await Extras.config()).activo.regalarPremium) return err(res, 409, 'Regalar Premium está pausado');
                para = String(req.body.para).trim().toLowerCase().replace(/^@/, '');
                if (para === req.usuario) return err(res, 400, 'Para ti mismo, compra Premium normalmente');
                const dest = /^[a-z0-9_.-]{3,20}$/.test(para) ? await Usuario.findOne({ usuario: para }).select('suspendido').lean() : null;
                if (!dest || dest.suspendido) return err(res, 404, `No encontramos a @${para}`);
            }
            if (!para) await antesDePagar?.(req.usuario, p.id);
            // Lo mismo por confirmarse con dinero: no gasta Lurs. Y mientras se cobra con Lurs, no se cobra con dinero en otra pantalla
            if (!para && p.tipo === 'plan') { intento = `lurs:${req.usuario}:${clave}`; await PC.abrir({ id: intento, usuario: req.usuario, producto: p.id, usd: 0, via: 'lurs' }); }
            const k = `${req.usuario}:${clave}`;
            // Un pago nuevo (repetir el mismo no cobra): primero el precio y después las preguntas, para que un sí nunca valga por un precio que no vio
            const precio = precioUC(p);
            if (!enCurso.has(k) && !(await LiveTx.exists({ ref: `${metodo}:${k}` }))) {
                const cambio = cambioPrecio(p, req.body?.visto, true); if (cambio) throw cambio;
                await avisarPrecio(req.usuario, p, req.body?.visto, precio, { moneda: 'lurs' });
                if (!para) await preguntar(req.usuario, p, req.body, { medio: 'lurs', precio });
            }
            if (!enCurso.has(k)) enCurso.set(k, pagarInterno(req.usuario, p, metodo, clave, para, req.body?.visto ?? precio).finally(() => enCurso.delete(k)));
            const [code, body] = await enCurso.get(k);
            if (intento) await PC.cerrar(intento);
            code === 200 ? ok(res, body) : err(res, code, body.error);
        } catch (e) { logger.error(`[tienda] pagar: ${enLog(e.message, 400)}`); err(res, e.status || 500, e.status ? e.message : 'No se pudo completar el pago', e.status ? extraDe(e) : undefined); }
        finally { if (intento) await PC.cerrar(intento).catch(() => {}); }
    });

    // ── PayPal (cualquier producto) ─────────────────────────────────────────
    app.post('/tienda/paypal/orden', verificarToken, async (req, res) => {
        try {
            if (!paypal.activo()) return err(res, 503, 'PayPal no está disponible en este momento');
            const p = parsear(req.body?.producto);
            const problema = await validarCompra(req.usuario, p, 'paypal');
            if (problema) return err(res, 409, problema);
            // Igual que con tarjeta: una cuenta sancionada (p. ej. por contracargo) no vuelve a pagar con PayPal
            if (await Usuario.exists({ usuario: req.usuario, listaNegraAdmin: true })) return err(res, 403, 'Tu cuenta no puede hacer pagos');
            // Una página abierta desde antes no manda la hora ni sabe mostrar esto al crear la orden (aquí no se cobra nada): se mira al capturar
            const sabe = !!req.body?.abierta;
            if (sabe) { await antesDePagar?.(req.usuario, p.id); await PC.libre(req.usuario, p.id); }
            // El precio que vio y el de la orden se fijan juntos: la pregunta que sigue ya no lo puede cambiar
            const cambio = cambioPrecio(p, req.body?.visto), usd = precioUsd(p, 'paypal'); if (cambio) throw cambio;
            if (sabe) await avisarPrecio(req.usuario, p, req.body?.visto, usd);
            if (sabe) await preguntar(req.usuario, p, req.body, { medio: 'paypal', precio: usd });
            ok(res, { orderID: await paypal.crearOrden({ usuario: req.usuario, referencia: p.id, usd, descripcion: descripcion(p) }) });
        } catch (e) { logger.error(`[tienda] paypal orden: ${enLog(`${e.message} ${e.detalle || ''}`, 700)}`); err(res, e.status || 500, e.status ? e.message : 'No se pudo crear la orden', e.status ? extraDe(e) : undefined); }
    });
    app.post('/tienda/paypal/capturar', verificarToken, async (req, res) => {
        let intento = '', nuevo = false;
        try {
            if (!paypal.activo()) return err(res, 503, 'PayPal no está disponible en este momento');
            const orderID = String(req.body?.orderID || '');
            const ref = `paypal:${orderID}`;
            const previa = await LiveTx.findOne({ ref }).lean();
            if (previa && previa.usuario !== req.usuario) return err(res, 403, 'Esta orden no es tuya');
            if (previa && previa.acreditada !== false) return ok(res, { repetida: true });   // a medias: se termina abajo
            // Antes de cobrar: que no haya un pago anterior de lo mismo sin resolver, y este queda anotado (modulos/pagosPorConfirmar.js)
            const o = await paypal.consultarOrden(orderID).catch(() => null), po = parsear(o?.referencia);
            if (!o && /^[A-Z0-9]{10,30}$/.test(orderID)) return err(res, 503, 'PayPal no respondió y no se te cobró nada. Inténtalo en un momento.');
            if (po?.tipo === 'plan' && o.estado === 'APPROVED') await antesDePagar?.(req.usuario, po.id);   // una ventana de pago en revisión o ya pagada (modulos/compras.js)
            if (po && po.tipo !== 'business' && o.usuario === req.usuario && o.estado !== 'COMPLETED') { nuevo = await PC.abrir({ id: ref, usuario: req.usuario, producto: po.id, usd: usdOrden(po, o.creada), via: 'paypal', orden: orderID }); intento = ref; }
            if (intento && nuevo && !req.body?.abierta) await avisarPrecio(req.usuario, po, null, o.monto ?? usdOrden(po, o.creada));
            // Lo que recibió antes de crear la orden ya se le preguntó al crearla; aquí, lo que haya llegado después (sin `abierta`, lo del último día)
            if (intento && nuevo) await preguntar(req.usuario, po, req.body, { medio: 'paypal', precio: o.monto ?? usdOrden(po, o.creada), desde: req.body?.abierta ? o.creada || Date.now() : 0, salvo: ref });
            const { captura, referencia, monto } = await paypal.capturar(orderID, { usuario: req.usuario, validarRef: r => !!parsear(r) && parsear(r).tipo !== 'business', usd: (r, cuando) => validosPayPal(parsear(r), cuando) });
            const p = parsear(referencia), entrega = await entregar(req.usuario, p, { ref, captureId: captura.id || '', metodo: 'paypal', usd: monto ?? precioUsd(p, 'paypal') });
            await PC.cerrar(ref);
            ok(res, entrega);
        } catch (e) {
            if (intento && await sinSaber(intento, nuevo, e)) { logger.warn(`[tienda] paypal captura sin confirmar: ${enLog(e.message, 400)}`); return err(res, 503, PagosPC.fallo('ahora').message, { code: 'PAGO_POR_CONFIRMAR' }); }
            if (e.status) { if (e.detalle) logger.warn(`[tienda] paypal captura: ${enLog(e.detalle, 400)}`); return err(res, e.status, e.message, { ...(e.reintentar ? { reintentar: true } : {}), ...extraDe(e) }); }
            logger.error(`[tienda] paypal capturar: ${e.message}`); err(res, 500, 'Error al confirmar el pago');
        }
    });

    // ── Mercado Pago: tarjeta con Card Payment Brick ────────────────────────
    const notificacionMP = () => {
        // Con firma, la URL y el evento Pagos se configuran en la aplicación de Mercado Pago.
        if (mp.webhookConfigurado() || !apiUrlSelf || !/^https:/.test(apiUrlSelf)) return undefined;
        return `${apiUrlSelf}/pagos/mercadopago/webhook`;
    };
    app.post('/pagos/mp/pagar', verificarToken, async (req, res) => {
        let intento = '', nuevo = false;
        try {
            if (!mp.activo()) return err(res, 503, 'El pago con tarjeta no está disponible en este momento');
            const p = parsear(req.body?.producto);
            const clave = String(req.body?.clave || '');
            if (!/^[A-Za-z0-9_-]{8,64}$/.test(clave)) return err(res, 400, 'Falta la clave del pago');
            const problema = await validarCompra(req.usuario, p, 'tarjeta_mp');
            if (problema) return err(res, 409, problema);
            const u = await Usuario.findOne({ usuario: req.usuario }).select('email listaNegraAdmin').lean();
            if (!u || u.listaNegraAdmin) return err(res, 403, 'Tu cuenta no puede hacer pagos');
            await antesDePagar?.(req.usuario, p.id);
            const cambio = cambioPrecio(p, req.body?.visto), usd = precioUsd(p, 'tarjeta_mp');
            if (cambio) { await PC.libre(req.usuario, p.id); throw cambio; }   // si repite un intento sin confirmar, eso es lo que tiene que saber
            await avisarPrecio(req.usuario, p, req.body?.visto, usd, { local: enLocal(usd), primero: () => PC.libre(req.usuario, p.id) });
            const monto = mp.montoLocal(usd);
            // Business con comisión: el neto del plan va al final (las referencias sin él siguen valiendo: neto = usd)
            // Al final, el intento: siempre el mismo para la misma clave, así cada cobro se puede buscar por aparte
            const idIntento = createHash('sha256').update(`${req.usuario}|${clave}|${p.id}`).digest('hex').slice(0, 24);
            const referencia = `${req.usuario}|${p.id}|${monto}|${usd}|${p.tipo === 'business' && usd !== p.usd ? p.usd : ''}|${idIntento}`;
            // Que no haya un pago anterior de lo mismo sin resolver, y este queda anotado antes de pedirlo (modulos/pagosPorConfirmar.js)
            nuevo = await PC.abrir({ id: `mp:${idIntento}`, usuario: req.usuario, producto: p.id, usd, via: 'mp', referencia });
            intento = `mp:${idIntento}`;
            if (nuevo) await preguntar(req.usuario, p, req.body, { medio: 'tarjeta', precio: usd, salvo: intento });
            const pago = await mp.pagar({
                formData: req.body?.formData, monto, descripcion: descripcion(p),
                // El monto cobrado va en la referencia (la fija el servidor): el webhook valida contra él, no contra el precio de ese momento
                referencia, idempotencia: `ug-${req.usuario}-${clave}`.slice(0, 64),
                notificacion: notificacionMP(), email: u.email,
            });
            // Shield D-07: con una clave de idempotencia repetida Mercado Pago devuelve el pago ORIGINAL. Si no es el de este
            // producto y este monto, no se entrega nada aquí (pagar el paquete barato y repetir la clave con uno caro);
            // el pago original lo entrega el webhook con su propia referencia.
            if (pago.referencia !== referencia || Number(pago.monto) !== monto) {
                logger.warn(`[tienda] MP ${enLog(pago.id)}: la respuesta no corresponde a ${p.id} (clave de pago reutilizada)`);
                if (!nuevo) throw new Error('el mismo intento, pedido antes con otro monto');   // sigue anotado: se confirma y se entrega solo
                await PC.cerrar(intento);
                require('../modulos/shield/auditoria').evento('pago: clave reutilizada', req.usuario, req.ip, `MP ${enLog(pago.id)} · ${p.id}`, 409);
                return err(res, 409, 'Ese pago ya se usó para otra compra. Recarga la página e inténtalo de nuevo.');
            }
            if (pago.status === 'approved') {
                const entrega = await entregar(req.usuario, p, { ref: `mp:${pago.id}`, captureId: `mp:${pago.id}`, metodo: 'tarjeta_mp', usd, neto: p.usd });
                await PC.cerrar(intento);
                if (entrega.incidencia) return err(res, 409, entrega.incidencia);
                return ok(res, { estado: 'aprobado', ...entrega });
            }
            if (pago.status === 'in_process' || pago.status === 'pending' || pago.status === 'authorized') {
                logger.info(`[tienda] Pago MP ${enLog(pago.id)} de @${enLog(req.usuario)} pendiente (${enLog(pago.detalle)})`);
                await PC.pendiente(intento);
                return ok(res, { estado: 'pendiente', mensaje: 'Tu banco está revisando el pago. Te lo entregaremos apenas se apruebe (suele tardar minutos).' });
            }
            await PC.cerrar(intento);
            return err(res, 402, MP.traducirRechazo(pago.detalle), { detalle: pago.detalle });
        } catch (e) {
            if (intento && await sinSaber(intento, nuevo, e)) { logger.warn(`[tienda] MP sin confirmar: ${enLog(e.detalle || e.message, 400)}`); return err(res, 503, PagosPC.fallo('ahora').message, { code: 'PAGO_POR_CONFIRMAR' }); }
            if (e.status) { if (e.detalle) logger.warn(`[tienda] MP: ${enLog(e.detalle, 400)}`); return err(res, e.status, e.message, extraDe(e)); }
            logger.error(`[tienda] MP pagar: ${e.message}`); err(res, 500, 'No se pudo completar el pago');
        }
    });

    /** Un pago consultado a Mercado Pago con nuestro token → entrega o reversión, una sola vez por pago. Lo usan el webhook y
     *  las compras en ventana (modulos/compras.js) y la revisión de pagos sin confirmar. → { estado: 'aprobada'|'revision'|'ajena'|'otro' } */
    async function aplicarPagoMP(pago) {
        const [usuarioRef, producto, montoRef, usdRef, netoRef, compraRef] = String(pago.referencia || '').split('|');
        const usuario = await cuentaActual(usuarioRef);   // si se cambió el nombre mientras el pago estaba pendiente
        const p = parsear(producto);
        if (!usuario || !p) return { estado: 'ajena' };
        // Reembolso parcial: Mercado Pago deja el pago en «approved». No se vuelve a entregar y queda para revisión en el panel.
        if (pago.status === 'approved' && pago.reembolsado > 0) {
            require('../modulos/shield/auditoria').evento('pago: reembolso parcial por revisar', usuario || usuarioRef, '', `MP ${enLog(pago.id)} · reembolsado ${enLog(pago.reembolsado)} de ${enLog(pago.monto)}`, 409);
            logger.warn(`[tienda] MP ${enLog(pago.id)}: reembolso parcial (${enLog(pago.reembolsado)}), revisar en el panel`);
        } else if (pago.status === 'approved') {
            // Business: el precio solo existe en la referencia que fijó el servidor (no hay precio "de hoy" con qué comparar)
            if (p.tipo === 'business' && !(parseFloat(montoRef) > 0 && parseFloat(usdRef) > 0)) { logger.warn(`[tienda] MP ${enLog(pago.id)}: plan Business sin monto en la referencia`); return { estado: 'revision' }; }
            const v = montoMPValido(pago, { montoRef, usdRef, moneda: mp.estado().moneda, actual: () => ({ monto: mp.montoLocal(precioUsd(p, 'tarjeta_mp')), usd: precioUsd(p, 'tarjeta_mp') }) });
            if (!v.ok) { require('../modulos/shield/auditoria').evento('conciliación: monto no coincide', usuario, '', `MP ${enLog(pago.id)} · ${p.id} · recibido ${enLog(pago.monto)} ${enLog(pago.moneda)} · esperado ${v.esperado}`, 409); logger.warn(`[tienda] MP ${enLog(pago.id)}: monto ${enLog(pago.monto)} ${enLog(pago.moneda)} no coincide con ${enLog(p.id)} (esperado ${enLog(v.esperado)})`); return { estado: 'revision' }; }
            await entregar(usuario, p, { ref: `mp:${pago.id}`, captureId: `mp:${pago.id}`, metodo: 'tarjeta_mp', usd: v.usd, neto: parseFloat(netoRef) || undefined,
                desde: (compraRef && await inicioCompra?.(compraRef)) || pago.creado });
            return { estado: 'aprobada' };
        } else if (['refunded', 'charged_back', 'cancelled'].includes(pago.status)) {
            await revertir(`mp:${pago.id}`, `Mercado Pago ${pago.status}`, pago.status === 'charged_back');   // reembolso propio (retracto) no restringe la cuenta
        }
        return { estado: 'otro' };
    }
    // Webhook: se consulta el pago a Mercado Pago con NUESTRO token, así que un
    // aviso falso no puede aprobar nada. Entrega pendientes y revierte reembolsos.
    // Se responde DESPUÉS de procesar: si la base falla, 500 y Mercado Pago reintenta (antes respondía 200
    // primero y un fallo pasajero dejaba un pago aprobado sin entregar). Entregar es idempotente (ref única).
    app.post('/pagos/mercadopago/webhook', async (req, res) => {
        try {
            if (!mp.configurado()) return res.sendStatus(204);
            if (!mp.activo()) return res.sendStatus(503);
            const modo = mp.modoFirma(), exigirFirma = modo === 'exigir';
            if (modo === 'sin' && produccion && Date.now() - avisoSinFirma > 3600e3) { avisoSinFirma = Date.now(); logger.error('[pagos] Webhook de Mercado Pago aceptado SIN firma en producción: configura MERCADOPAGO_WEBHOOK_SECRET.'); }
            const idURL = req.query['data.id'];
            if (modo !== 'sin') {
                const v = mp.verificarFirmaWebhook(idURL, req.get('x-request-id'), req.get('x-signature'));
                if (!v.ok && exigirFirma) { require('../modulos/shield/auditoria').evento('webhook MP rechazado', 'mercadopago', req.ip, `firma no válida: ${v.motivo}`, 401); return res.sendStatus(401); }
                // Modo observar: solo el motivo y el desfase, nunca cabeceras ni secretos
                if (!v.ok && Date.now() - avisoObservar > 60e3) avisoObservar = Date.now(), logger.warn(`[pagos] webhook MP con firma no válida (modo observar): ${v.motivo}${v.desfaseS != null ? ` · desfase ${v.desfaseS} s` : ''}`);
            }
            const tipo = req.query.type || req.body?.type || req.body?.topic || req.query.topic;
            const id = exigirFirma ? idURL : (idURL || req.body?.data?.id || req.query.id);
            if (tipo !== 'payment' || !/^\d{5,20}$/.test(String(id || ''))) return res.sendStatus(200);
            const pago = await mp.obtener(id);
            if (!pago) return res.sendStatus(500);   // no se pudo consultar: que Mercado Pago reintente
            await aplicarPagoMP(pago);
            res.sendStatus(200);
        } catch (e) { logger.error(`[tienda] webhook MP: ${e.message}`); if (!res.headersSent) res.sendStatus(500); }
    });

    // ── Recordatorio de vencimiento del pase (2 días antes, uno por periodo) ──
    async function recordar() {
        try {
            const ahora = new Date();
            const pronto = await Usuario.find({ planHasta: { $gt: ahora, $lte: new Date(Date.now() + 2 * 864e5) }, planRecordatorio: { $ne: false } })
                .select('usuario planId planHasta planAvisadoHasta').limit(500).lean();
            const avisar = pronto.filter(u => !u.planAvisadoHasta || +new Date(u.planAvisadoHasta) !== +new Date(u.planHasta));
            if (!avisar.length) return;
            await Notificacion.insertMany(avisar.map(u => ({ destinatario: u.usuario, tipo: 'sistema', emisor: 'Lurveta', itemTitle: 'Tu Premium vence', leida: false, fecha: new Date(),
                mensaje: `⏳ Tu ${nombrePlan(u.planId)} vence el ${new Date(u.planHasta).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })}. Renuévalo para seguir con ${usoDe(u.planId)}, y más visibilidad (no hay cobros automáticos).` })), { ordered: false });
            for (const u of avisar) await Usuario.updateOne({ usuario: u.usuario }, { $set: { planAvisadoHasta: u.planHasta } });
            logger.info(`[tienda] Recordatorio de vencimiento enviado a ${avisar.length} usuario(s)`);
        } catch (e) { logger.warn(`[tienda] recordar: ${e.message}`); }
    }
    setTimeout(recordar, 120000).unref();
    setInterval(recordar, 60 * 60000).unref();
    let conciliandoPlanes = false, cursorPlanes = null;
    async function recuperarPlanes() {
        if (conciliandoPlanes) return;
        conciliandoPlanes = true;
        try {
            const filas = await LiveTx.find({ tipo: { $in: ['plan', 'business', 'compra'] }, reversionPendiente: true, estado: { $ne: 'revertida' }, ...(cursorPlanes ? { _id: { $gt: cursorPlanes } } : {}) }).sort({ _id: 1 }).limit(100).lean();
            cursorPlanes = filas.length === 100 ? filas[filas.length-1]._id : null;
            for (const tx of filas) try { await (tx.tipo === 'business' ? revertirBusiness : tx.tipo === 'compra' ? revertirCompra : revertirPlan)(tx, tx.motivoReversion || 'Reembolso pendiente', tx.sancionarReversion === true); }
            catch (e) { logger.error('[tienda/conciliacion] ' + tx.ref + ': ' + e.message); }
        } catch (e) { logger.error('[tienda/conciliacion] ' + e.message); }
        finally { conciliandoPlanes = false; }
    }
    setInterval(recuperarPlanes, 5 * 60000).unref();
    // Cobros de Lurs que una caída dejó sin registro: se devuelven; con registro, se cierran (modulos/upcoins.js)
    const recuperarCobros = () => UC.recuperarCobros(Usuario, LiveTx, { logger,
        alDevolver: (u, a) => require('../modulos/shield/auditoria').evento('cobro sin registro devuelto', u, '', `${a.c + a.g} Lurs`) }).catch(e => logger.error('[tienda/cobros] ' + e.message));
    setInterval(recuperarCobros, 60000).unref();
    setTimeout(recuperarCobros, 5000).unref();
    // Cobros con dinero que la pasarela dejó sin responder: se le pregunta de nuevo y, si pasaron, se entregan
    const PC = PagosPC.crear({ buscarMP: r => mp.buscarPorReferencia(r), aplicarPagoMP, ordenPayPal: id => paypal.consultarOrden(id), completarPayPal, logger, veces: (u, producto, desde) => veces(u, parsear(producto), desde),
        entregado: async ref => !!(await LiveTx.exists({ ref, acreditada: { $ne: false } })),
        evento: (tipo, u, detalle) => require('../modulos/shield/auditoria').evento(tipo, u, '', detalle, 409) });
    /** Lo que la cuenta recibió de este producto desde esa hora, por cualquier medio (sin regalos ni devueltas). null: no aplica. */
    function recibido(usuario, p, desde) {
        const que = p?.tipo === 'plan' ? { tipo: 'plan', planId: p.plan.id, destinatario: { $in: ['', null] } } : p?.tipo === 'business' ? { tipo: 'business', planId: p.id }
            : p?.tipo === 'impulso' ? { tipo: 'compra', planId: p.id } : p?.tipo === 'monedas' ? { tipo: 'compra', planId: { $in: ['', null] }, monedas: p.paquete.monedas } : null;
        return que && { ...que, usuario, estado: { $ne: 'revertida' }, fecha: { $gt: new Date(desde) } };
    }
    const veces = async (usuario, p, desde) => { const f = recibido(usuario, p, desde); return f ? LiveTx.countDocuments(f) : 0; };
    /**
     * Antes de cobrar, dos cosas se preguntan y no se cobran sin un sí:
     *  - ya recibió lo mismo después de abrir esta pantalla (`abierta`, hora del servidor) o en los últimos minutos;
     *  - tiene un pago sin resolver de lo mismo (ya pasó el plazo y puede volver a pagar) o de otro plan, y podría terminar con los dos.
     * El sí es el identificador que acompaña a cada pregunta: sale de la compra o del pago por el que se pregunta, del `medio`, del
     * `precio` y de la hora, así que vale para ese aviso, ese medio de pago y ese precio, unos minutos, y deja de valer apenas hay otra
     * compra. Nunca reemplaza el candado: se mira con el cobro ya anotado.
     */
    async function preguntar(usuario, p, cuerpo, { medio, precio, desde = 0, salvo = '' }) {
        const si = (Array.isArray(cuerpo?.si) ? cuerpo.si : []).slice(-5).map(String), t = Date.now(), abierta = Number(cuerpo?.abierta) || (/^ventana/.test(medio) ? t : t - SIN_HORA);   // la app no tiene página que recargar
        const sinUnSi = (motivo, id, pregunta, boton, error) => {
            const sello = h => `${h}.${createHash('sha256').update(`${motivo}|${usuario}|${p.id}|${id}|${medio}|${precio}|${h}`).digest('hex').slice(0, 32)}`;
            if (!si.some(x => { const h = Number(x.split('.')[0]); return h <= t && t - h < VALE_SI && x === sello(h); }))
                throw Object.assign(new Error(error), { status: 409, code: motivo, pregunta: { texto: pregunta, boton, si: sello(t) } });
        };
        const productos = [p.id, ...(p.tipo === 'plan' ? PLANES.map(x => `plan:${x.id}`).filter(x => x !== p.id) : [])];
        const dudas = [...await PC.dudas(usuario, productos, salvo), ...(await dudasVentana?.(usuario, productos, p.id) || [])];   // lo que ya pasó se entrega aquí mismo
        const f = recibido(usuario, p, desde || Math.min(abierta, t - RECIENTE)), ya = f && await LiveTx.findOne(f).sort({ fecha: -1, _id: -1 }).select('fecha').lean();
        if (ya) sinUnSi('OTRA_VEZ', ya._id, `Ya lo compraste ${haceDe(t - ya.fecha)}. ¿Quieres comprarlo otra vez?`, 'Sí, comprarlo otra vez', `Ya lo compraste ${haceDe(t - ya.fecha)}. No se te cobró otra vez. Para comprarlo de nuevo, recarga la página.`);
        for (const c of dudas) {
            if (c.producto === p.id) {
                if (c.estado === 'aprobada') continue;
                const como = `Tu pago anterior de ${nombreDe(p)} todavía no se resuelve. Si se aprueba, recibirás los dos.`;
                sinUnSi('SIN_RESOLVER', c._id, `${como} ¿Quieres pagarlo otra vez?`, 'Sí, pagarlo otra vez', `${como} No se te cobró nada ahora. Si quieres pagarlo otra vez, recarga la página.`); continue;
            }
            const otro = parsear(c.producto).plan.nombre;
            const como = c.estado === 'aprobada' ? `Tu pago de ${otro} acaba de aprobarse. Tendrás los dos planes.`
                : c.estado === 'pendiente' ? `Tu pago de ${otro} sigue en revisión. Si se aprueba, tendrás los dos planes.` : `Todavía estamos confirmando si tu pago de ${otro} pasó. Si pasó, tendrás los dos planes.`;
            sinUnSi('OTRO_PLAN', c._id, `${como} ¿Quieres comprar también ${p.plan.nombre}?`, `Sí, comprar también ${p.plan.nombre}`, `${como} No se te cobró nada ahora. Si quieres comprar también ${p.plan.nombre}, recarga la página.`);
        }
    }
    const nombreDe = p => p.tipo === 'plan' ? p.plan.nombre : p.tipo === 'monedas' ? descripcion(p) : p.nombre ? `Business ${p.nombre}` : 'esto';
    const extraDe = e => ({ ...(e.code ? { code: e.code } : {}), ...(e.pregunta ? { pregunta: e.pregunta } : {}) });
    /** Un error al cobrar: ¿quedó la duda de si se cobró? Si la hay, el pago sigue anotado; si no, se borra. */
    async function sinSaber(intento, nuevo, e) {
        if (e.detalle === 'PENDING') { await PC.pendiente(intento); return false; }   // PayPal lo está revisando: se dice como siempre
        // Repetir un intento que ya estaba en duda tampoco la aclara, aunque esta vez conteste que no
        if (!nuevo || (!e.antesDeEnviar && (e.incierto || !e.status))) return true;
        await PC.cerrar(intento); return false;
    }
    const revisarPagos = () => PC.revisar().catch(e => logger.error('[tienda/pagos] ' + e.message));
    setInterval(revisarPagos, 60000).unref();
    setTimeout(revisarPagos, 15000).unref();

    // Nombre que trae una referencia de pago → nombre actual de esa misma cuenta (los nombres cambiados quedan reservados con su _id)
    async function cuentaActual(nombre) {
        nombre = String(nombre || '').toLowerCase();
        if (!nombre) return '';
        if (await Usuario.exists({ usuario: nombre })) return nombre;
        const r = await require('../modulos/nombresReservados').Modelo.findOne({ _id: nombre }).lean();
        const u = r?.uid ? await Usuario.findById(r.uid).select('usuario').lean() : null;
        if (u) logger.warn(`[tienda] pago a nombre de @${nombre}: entregado a la misma cuenta, ahora @${u.usuario}`);
        return u?.usuario || '';
    }

    // Captura de PayPal que quedó PENDIENTE (revisión de riesgo, eCheck) y se completó después: llega por webhook.
    // Se vuelve a consultar la orden con nuestro token (dueño, producto y monto) y se entrega una sola vez (ref única).
    async function completarPayPal(orderID, usuarioRef) {
        if (!paypal.activo() || !/^[A-Z0-9]{10,30}$/.test(orderID) || !/^[a-z0-9_.-]{3,40}$/.test(usuarioRef)) return;
        const ref = `paypal:${orderID}`;
        const previa = await LiveTx.findOne({ ref }).select('acreditada').lean();
        if (previa && previa.acreditada !== false) return;
        try {
            const { captura, referencia, creada, monto } = await paypal.capturar(orderID, { usuario: usuarioRef, validarRef: r => !!parsear(r) && parsear(r).tipo !== 'business', usd: (r, cuando) => validosPayPal(parsear(r), cuando) });
            const p = parsear(referencia), usuario = await cuentaActual(usuarioRef);
            if (!usuario) { logger.error(`[tienda] PayPal ${orderID}: la cuenta @${usuarioRef} ya no existe; queda para revisión`); return; }
            await entregar(usuario, p, { ref, captureId: captura.id || '', metodo: 'paypal', usd: monto ?? precioUsd(p, 'paypal'), desde: creada });
            logger.info(`[tienda] PayPal ${orderID}: pago pendiente completado y entregado a @${usuario}`);
        } catch (e) {
            if (e.status && e.status < 500) { logger.warn(`[tienda] PayPal ${orderID} (webhook): ${e.message}`); return; }   // no es de la tienda o sigue pendiente
            throw e;   // 500: PayPal reintenta
        }
    }

    /** Una orden de PayPal abierta en ventana (modulos/compras.js): si la persona ya la aprobó, se cobra y se entrega; una sola vez.
     *  → { estado: 'abierta'|'pendiente'|'rechazada'|'aprobada', motivo?, pago? } */
    async function confirmarPayPal(orderID, usuario, { cobrar = true } = {}) {
        const ref = `paypal:${orderID}`, previa = await LiveTx.findOne({ ref }).select('acreditada').lean();
        if (previa && previa.acreditada !== false) { await PC.cerrar(ref); return { estado: 'aprobada', pago: ref }; }
        const o = await paypal.consultarOrden(orderID);
        if (!o) throw new Error('PayPal no respondió la consulta');
        if (o.captura === 'PENDING') return { estado: 'pendiente' };
        if (o.captura === 'REFUNDED') return { estado: 'rechazada', motivo: 'PayPal devolvió este pago. Si todavía lo quieres, paga de nuevo.' };
        if (o.captura === 'DECLINED' || o.captura === 'FAILED' || o.estado === 'VOIDED') return { estado: 'rechazada', motivo: 'PayPal no aprobó el pago. Prueba con otro medio.' };
        if (o.estado !== 'APPROVED' && o.estado !== 'COMPLETED') return { estado: 'abierta' };
        if (o.estado === 'APPROVED' && !cobrar) return { estado: 'abierta' };   // la canceló: sin cobrar, PayPal la vence sola
        const cuenta = await cuentaActual(usuario), po = parsear(o.referencia);
        let intento = '', nuevo = false;
        try {
            if (cuenta && po && o.estado === 'APPROVED') { nuevo = await PC.abrir({ id: ref, usuario: cuenta, titular: usuario, producto: po.id, usd: usdOrden(po, o.creada), via: 'paypal', orden: orderID }); intento = ref; }
            const { captura, referencia, creada, monto } = await paypal.capturar(orderID, { usuario, validarRef: r => !!parsear(r) && parsear(r).tipo !== 'business', usd: (r, cuando) => validosPayPal(parsear(r), cuando),
                antesDeCobrar: x => noRepetir(cuenta, parsear(x.referencia), x.creada) });
            const p = parsear(referencia);
            if (!cuenta) return { estado: 'pendiente', motivo: 'Estamos revisando el pago.' };
            await entregar(cuenta, p, { ref, captureId: captura.id || '', metodo: 'paypal', usd: monto ?? precioUsd(p, 'paypal'), desde: creada });
            await PC.cerrar(ref);
            return { estado: 'aprobada', pago: ref };
        } catch (e) {
            // Hay otro pago de lo mismo: esta orden no se cobró. Si ya pasó, la compra se cierra en modulos/compras.js
            if (['YA_PAGADA', 'PAGO_POR_CONFIRMAR', 'PAGO_PENDIENTE'].includes(e.code)) { if (nuevo) await PC.cerrar(ref); return { estado: 'abierta' }; }
            const duda = intento && await sinSaber(intento, nuevo, e);   // si queda la duda, sigue anotada y la resuelve modulos/pagosPorConfirmar.js
            if (e.detalle === 'PENDING') return { estado: 'pendiente' };
            if (e.status === 402 && !duda) return { estado: 'rechazada', motivo: e.message };
            throw e;
        }
    }

    Precios.revisar(logger);
    /** Lo mismo para la compra en ventana (rutas/compras.js): en Mercado Pago el precio también va en pesos. */
    const avisarVentana = async (usuario, p, visto, medio) => { if (p?.tipo === 'plan') { const usd = precioUsd(p); await avisarPrecio(usuario, p, visto, usd, { local: medio === 'mercadopago' ? enLocal(usd) : '' }); } };
    return { PLANES, parsear, precioUsd, cambioPrecio, avisarPrecio: avisarVentana, descripcion, validarCompra, traducirRechazo: MP.traducirRechazo, entregar, revertir, recuperarPlanes, recuperarCobros, mp, metodos, notificacionMP, aplicarPagoMP, confirmarPayPal, completarPayPal, yaPagada, revisarPagos: n => PC.revisar(n), libre: (u, producto) => PC.libre(u, producto), preguntar, vincular: o => { if (o?.alPagarPlan) alPagarPlan = o.alPagarPlan; if (o?.inicioCompra) inicioCompra = o.inicioCompra; if (o?.dudasVentana) dudasVentana = o.dudasVentana; if (o?.alRevertirCompra) alRevertirCompra = o.alRevertirCompra; if (o?.antesDePagar) antesDePagar = o.antesDePagar; } };
}

/**
 * Webhook de Mercado Pago: ¿el pago aprobado coincide con lo que cobró el servidor?
 * El monto fijado al cobrar viaja en la referencia (la escribe el servidor, no el navegador):
 * así un pago que el banco aprueba tarde no se pierde si cambió la tasa o el precio.
 * Pagos anteriores sin monto en la referencia: se comparan con el precio actual (`actual()`).
 */
function montoMPValido(pago, { montoRef, usdRef, moneda, actual }) {
    const fijado = parseFloat(montoRef), usdFijado = parseFloat(usdRef);
    const conRef = Number.isFinite(fijado) && fijado > 0;
    const hoy = conRef ? null : actual();
    const esperado = conRef ? fijado : hoy.monto;
    const ok = Math.abs(Number(pago.monto) - esperado) <= 1 && (!pago.moneda || !moneda || pago.moneda === moneda);
    return { ok, esperado, usd: conRef && Number.isFinite(usdFijado) && usdFijado > 0 ? usdFijado : (hoy || actual()).usd };
}

module.exports = { registrar, montoMPValido, PLANES, BENEFICIOS_PASE, beneficios, BONO_PAQUETE, PAQUETES_IA, IMPULSO, parsear, precioUsd, precioUC };
