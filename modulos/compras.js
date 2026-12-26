/**
 * modulos/compras.js — Comprar un plan en la ventana de Mercado Pago (Checkout Pro) o de PayPal, desde la app de Nexa o la web.
 *
 * Decisión del dueño (25 dic 2026): mismo precio, mismo plan y misma activación en la app y en lurveta.com. Aquí no hay
 * precios ni entregas propias: el precio lo pone rutas/tienda.js y el plan lo entrega su `entregar` (una vez por pago).
 *
 *  - La tarjeta se escribe en la página de ellos: ni Nexa ni este servidor la ven.
 *  - Nada se da por pagado porque lo diga la app o la dirección de vuelta: se le pregunta al proveedor con nuestro token.
 *  - Una compra viva por cuenta. Tocar «Pagar» dos veces devuelve la misma ventana; con un pago en revisión (PSE, banco)
 *    no se abre otro. Al cambiar de medio, la ventana anterior se cierra antes.
 *  - Además del aviso del proveedor, las compras vivas se revisan solas (`revisar`): si el aviso no llega, el plan se
 *    enciende igual. También las ya cerradas de Mercado Pago, hasta saber que nadie las pagó.
 *  - Si Mercado Pago no contesta cómo quedó una, no se abre otro cobro de lo mismo, y cancelarla espera la respuesta. Pasado el tope
 *    se puede volver a pagar (el servidor lo pregunta antes) y la que quedó sin respuesta sale en el panel.
 *
 * Estados: abierta → pendiente → aprobada; abierta → rechazada (se puede reintentar) | cancelada | vencida.
 */
'use strict';
const { randomBytes } = require('node:crypto');
const { fallo: porConfirmar, hora } = require('./pagosPorConfirmar');

const DURA = 60 * 60e3;               // la ventana sirve una hora
const REUSA = 10 * 60e3;              // y se vuelve a ofrecer si le quedan más de 10 minutos
const MAX_PENDIENTE = 7 * 864e5;      // PSE y revisiones del banco: hasta 7 días
const DUDA = 60 * 60e3;               // sin respuesta de Mercado Pago: hasta cuándo no se abre otro cobro de lo mismo
const SEGUIR = 864e5, FIN = 30 * 864e5;   // una ventana cerrada sin pago se sigue mirando un día; una sin resolver, treinta
const MEDIOS = { mercadopago: 'tarjeta_mp', paypal: 'paypal' };
const VIVAS = ['abierta', 'pendiente', 'rechazada'];
const esId = s => /^[a-f\d]{24}$/.test(String(s || ''));

/** Compras en Mongo. `viva` es único por cuenta: ni dos toques a la vez ni dos copias del servidor crean dos compras. */
function repoMongo(mongoose) {
    const M = mongoose.models.CompraVentana || mongoose.model('CompraVentana', new mongoose.Schema({
        _id: String, usuario: { type: String, index: true }, viva: { type: String, unique: true, sparse: true }, producto: String, medio: String,
        monto: Number, moneda: String, usd: Number, referencia: String, externo: String, url: String, canal: String,
        estado: String, motivo: String, pago: String, creada: Date, expira: Date, revisarEn: { type: Date, index: true }, cerrada: Date,
        duda: Date, sinResolver: Boolean, cancelar: Boolean, avisar: Boolean,   // desde cuándo no se sabe; soltada sin saber; la persona quiso cancelar; al panel
    }, { collection: 'compras_ventana', versionKey: false }));
    return {
        listo: () => M.init(),
        crear: d => M.create(d).then(() => true).catch(e => { if (e?.code === 11000) return false; throw e; }),
        leer: id => M.findById(id).lean(),
        viva: usuario => M.findOne({ viva: usuario }).lean(),
        sueltas: usuario => M.find({ usuario, sinResolver: true }).limit(20).lean(),
        cambiar: (id, set, unset = []) => M.updateOne({ _id: id }, { $set: set, ...(unset.length ? { $unset: Object.fromEntries(unset.map(k => [k, 1])) } : {}) }),
        porRevisar: (ahora, n) => M.find({ revisarEn: { $lte: ahora } }).sort({ revisarEn: 1 }).limit(n).lean(),
    };
}
function repoMemoria() {
    const m = new Map(), copia = o => o ? { ...o } : null;
    return {
        listo: async () => {},
        crear: async d => { if (d.viva && [...m.values()].some(x => x.viva === d.viva)) return false; m.set(d._id, { ...d }); return true; },
        leer: async id => copia(m.get(id)),
        viva: async usuario => copia([...m.values()].find(x => x.viva === usuario)),
        sueltas: async usuario => [...m.values()].filter(x => x.usuario === usuario && x.sinResolver).map(copia),
        cambiar: async (id, set, unset = []) => { const x = m.get(id); if (!x) return; Object.assign(x, set); for (const k of unset) delete x[k]; },
        porRevisar: async (ahora, n) => [...m.values()].filter(x => x.revisarEn && x.revisarEn <= ahora).sort((a, b) => a.revisarEn - b.revisarEn).slice(0, n).map(copia),
        _todas: m,
    };
}

const fallo = (status, code, mensaje, extra = {}) => Object.assign(new Error(mensaje), { status, code, extra });

/**
 * @param {object} d { repo, mp, paypal, parsear, precioUsd, descripcion, validar(usuario,p,metodo), puedePagar(usuario) → correo|null,
 *   aplicarPagoMP(pago) → {estado,motivo}, confirmarPayPal(orderID, usuario, {cobrar}) → {estado,motivo}, urlApi(), alDoble?, logger, ahora?,
 *   yaPagada?(usuario, p, desde) → ¿pagó ese plan por otro medio después de abrir esta compra?, mercadoPagoAbierto?(usuario) → el interruptor }
 */
function crear(d) {
    const { repo, mp, paypal, logger } = d, ahora = d.ahora || (() => new Date());
    const turnos = new Map();   // una operación a la vez por cuenta en este proceso
    const enTurno = (usuario, fn) => {
        const t = (turnos.get(usuario) || Promise.resolve()).catch(() => {}).then(fn);
        turnos.set(usuario, t); t.catch(() => {}).finally(() => { if (turnos.get(usuario) === t) turnos.delete(usuario); });
        return t;
    };
    const TODO = ['viva', 'revisarEn', 'duda', 'sinResolver', 'cancelar', 'avisar'];
    /** Cierra la compra. En una ventana de Mercado Pago que llegó a abrirse se sigue mirando un rato: alguien pudo pagarla justo antes. */
    const cerrar = (c, estado, extra = {}) => {
        const set = { estado, cerrada: ahora(), ...(c.medio === 'mercadopago' && c.url && estado !== 'aprobada' ? { revisarEn: new Date(+ahora() + 10 * 60e3) } : {}), ...extra };
        return repo.cambiar(c._id, set, TODO.filter(k => !(k in set)));
    };

    const publico = c => {
        const p = d.parsear(c.producto), espera = c.viva && c.cancelar;   // quiso cancelar y todavía no se sabe si alcanzó a pagar
        return { id: c._id, estado: espera ? 'pendiente' : c.estado, producto: c.producto, nombre: p?.plan?.nombre || '', medio: c.medio, monto: c.monto, moneda: c.moneda, usd: c.usd,
            motivo: espera ? 'Estamos confirmando si alcanzaste a pagar. Si no pagaste, se cancela sola.' : c.motivo || null, creada: c.creada, regalo: p?.plan?.monedasRegalo || 0 };
    };

    /**
     * Pregunta al proveedor cómo va la compra y, si está pagada, entrega. Nunca lanza por un fallo pasajero: deja lo que había y
     * `sinSaber: true` si pudo haberse pagado sin que lo sepamos. (En PayPal no pasa: solo se cobra desde aquí, y ese cobro queda
     * anotado en modulos/pagosPorConfirmar.js.)
     */
    async function conciliar(c) {
        if (c.estado === 'aprobada') return c;
        const t = +ahora(), edad = t - +new Date(c.creada), posible = c.medio === 'mercadopago' && !!c.url;
        // Cada vez con más calma: cada pocos minutos, luego cada 10, después cada hora y al final cada 12
        const en = primero => new Date(t + (edad < 20 * 60e3 ? primero : edad < 6 * 3600e3 ? 10 * 60e3 : edad < MAX_PENDIENTE ? 3600e3 : 12 * 3600e3));
        const guardar = async (set, quitar = []) => { await repo.cambiar(c._id, set, quitar); const x = { ...c, ...set }; for (const k of quitar) delete x[k]; return x; };
        /** Se acabó el plazo sin saber: la cuenta puede seguir, y esta queda en el panel y se sigue preguntando. */
        const soltar = async set => { d.alTope?.(c); return guardar({ ...set, sinResolver: true, avisar: true, ...(c.viva ? { estado: 'vencida', cerrada: ahora() } : {}) }, ['viva', 'cancelar']); };
        let r = null;
        try {
            // En PayPal la plata solo sale cuando el servidor la cobra: una compra cancelada (o cambiada por otro medio) ya no se cobra
            r = c.medio === 'paypal' ? await d.confirmarPayPal(c.externo, c.usuario, { cobrar: c.estado !== 'cancelada' }) : await conciliarMP(c);
        } catch (e) {
            logger.warn(`[compras] ${c._id}: no se pudo consultar (${e.message}); se reintenta`);
            if (!c.viva && !c.revisarEn) return c;
            const duda = c.duda || new Date(t), set = { duda, revisarEn: c.viva && edad < MAX_PENDIENTE ? new Date(t + 5 * 60e3) : en(5 * 60e3) };
            if (edad > FIN) return guardar({ cerrada: ahora() }, ['revisarEn', 'sinResolver', 'viva']);
            const tarde = edad > MAX_PENDIENTE || (posible && c.estado !== 'pendiente' && t - +new Date(duda) > DUDA);
            // Que una que siempre falla no tape a las demás en la revisión automática, ni se quede viva para siempre
            if (c.viva && tarde && !posible) { await cerrar(c, 'vencida'); return { ...c, viva: undefined, estado: 'vencida' }; }
            const x = tarde && !c.avisar && (c.viva || c.sinResolver) ? await soltar(set) : await guardar(set);
            return { ...x, sinSaber: posible && !!(x.viva || x.sinResolver) };
        }
        if (r.estado === 'aprobada') { await cerrar(c, 'aprobada', { pago: r.pago || '', motivo: '' }); return { ...c, viva: undefined, estado: 'aprobada', motivo: '' }; }
        if (r.estado === 'pendiente') {
            const set = { motivo: r.motivo || '', revisarEn: en(2 * 60e3) };
            if (edad > FIN) return guardar({ motivo: set.motivo }, ['revisarEn', 'sinResolver', 'viva']);
            if (edad >= MAX_PENDIENTE) return c.avisar ? guardar(set) : c.medio === 'paypal' ? (await cerrar(c, 'vencida'), { ...c, viva: undefined, estado: 'vencida' }) : soltar(set);
            return guardar({ ...set, estado: 'pendiente', ...(c.viva ? {} : { sinResolver: true }) }, ['duda', 'cancelar']);   // una ya cerrada que sí se pagó: vuelve a contar
        }
        if (!c.viva) {   // cerrada y sin pago: se queda así; se mira un rato más y ya
            if (!c.revisarEn && !c.sinResolver) return c;
            const mas = c.medio === 'mercadopago' && edad < SEGUIR;
            return guardar({ ...(c.estado === 'pendiente' ? { estado: 'cancelada', motivo: r.motivo || '' } : {}), ...(mas ? { revisarEn: en(10 * 60e3) } : {}) }, ['duda', 'sinResolver', 'avisar', ...(mas ? [] : ['revisarEn'])]);
        }
        if (c.cancelar) { await apagarVentana(c); await cerrar(c, 'cancelada'); return { ...c, viva: undefined, estado: 'cancelada' }; }
        // Pagó este mismo plan por otro camino mientras esta ventana seguía abierta: se cierra para que no se cobre también aquí
        if (await d.yaPagada?.(c.usuario, d.parsear(c.producto), c.creada)) {
            const motivo = 'Ya pagaste este plan por otro medio. Aquí no se te cobró.';
            await apagarVentana(c); await cerrar(c, 'cancelada', { motivo }); return { ...c, viva: undefined, estado: 'cancelada', motivo };
        }
        if (t > +new Date(c.expira)) { await cerrar(c, 'vencida'); return { ...c, viva: undefined, estado: 'vencida' }; }
        return guardar({ estado: r.estado === 'rechazada' ? 'rechazada' : 'abierta', motivo: r.motivo || '', revisarEn: new Date(t + 3 * 60e3) }, ['duda']);
    }
    async function conciliarMP(c) {
        const pagos = await mp.buscarPorReferencia(c.referencia);
        if (!pagos) throw new Error('Mercado Pago no respondió la búsqueda');
        const aprobados = pagos.filter(p => p.status === 'approved');
        if (aprobados.length) {
            let ultimo = null;
            for (const p of aprobados) { const x = await d.aplicarPagoMP(p); if (x.estado === 'aprobada') ultimo = p; }
            if (aprobados.length > 1) d.alDoble?.(c, aprobados.map(p => p.id));   // pagó dos veces la misma ventana: se entregó y queda para devolver
            if (ultimo) return { estado: 'aprobada', pago: `mp:${ultimo.id}` };
            return { estado: 'pendiente', motivo: 'Estamos revisando el pago.' };
        }
        if (pagos.some(p => ['pending', 'in_process', 'authorized', 'in_mediation'].includes(p.status))) return { estado: 'pendiente' };
        const no = pagos.find(p => p.status === 'rejected' || p.status === 'cancelled');
        return no ? { estado: 'rechazada', motivo: d.traducirRechazo(no.detalle) } : { estado: 'abierta' };
    }

    /** Cierra la ventana anterior en el proveedor para que nadie pague dos veces. Best effort: el pago igual se entregaría. */
    async function apagarVentana(c) { if (c.medio === 'mercadopago' && c.externo) await mp.vencerPreferencia(c.externo).catch(() => {}); }

    /** Si esa compra impide cobrar lo mismo otra vez, lanza con lo que hay que decirle a la persona. */
    function frena(c) {
        const compra = publico(c), libreEn = +new Date(c.creada) + MAX_PENDIENTE;
        if (c.estado === 'aprobada') throw fallo(409, 'YA_PAGADA', 'Ese pago ya pasó y tu plan está activo.', { compra });
        if (c.estado === 'pendiente') throw fallo(409, 'PAGO_PENDIENTE', `Tienes un pago en revisión y no te cobramos otra vez. Puedes cerrar esta página: tu plan se enciende solo apenas lo aprueben. Si no responden, podrás volver a pagarlo desde el ${hora(libreEn)}.`, { compra });
        if (c.sinSaber) throw Object.assign(porConfirmar('en_curso', Date.now() + Math.max(0, +new Date(c.duda) + DUDA - +ahora())), { extra: { compra } });
    }
    /** Las que se soltaron sin resolver y todavía impiden pagar lo mismo (las del panel ya no: ahí se pregunta). */
    async function frenanSueltas(usuario, producto) {
        for (const x of await repo.sueltas(usuario)) if (x.producto === producto && !x.avisar) frena(await conciliar(x));
    }

    /**
     * Antes de cobrar un plan por otro camino (tarjeta en la web, botón de PayPal o Lurs): si hay una ventana de ese plan con el pago
     * en revisión, sin confirmar o ya pagada, no se cobra otra vez; si solo estaba abierta, se cierra para que no quede quien la pague
     * después. Si la que está sin resolver es de otro plan, no frena: la tienda lo pregunta (`dudas`).
     */
    const antesDePagar = (usuario, producto) => enTurno(usuario, async () => {
        const p = d.parsear(producto);
        if (p?.tipo !== 'plan') return;
        const previa = await repo.viva(usuario);
        if (previa) {
            const c = await conciliar(previa), duda = c.estado === 'pendiente' || c.sinSaber;
            if (!duda || c.producto === p.id) frena(c);
            if (c.viva && !duda) { await apagarVentana(c); await cerrar(c, 'cancelada'); }
        }
        await frenanSueltas(usuario, p.id);
    });
    /** Ventanas de Mercado Pago sin resolver entre esos productos. Las de `propio` solo si ya pasó su plazo: antes, frenan. */
    const dudas = (usuario, productos, propio) => enTurno(usuario, async () => {
        const viva = await repo.viva(usuario), r = [];
        for (const x of [...(viva ? [viva] : []), ...await repo.sueltas(usuario)]) {
            if (x.medio !== 'mercadopago' || !productos.includes(x.producto)) continue;
            const c = await conciliar(x);
            if ((c.estado === 'pendiente' || c.sinSaber || c.sinResolver) && (c.producto !== propio || c.avisar)) r.push({ _id: c._id, producto: c.producto, estado: c.estado === 'pendiente' ? 'pendiente' : 'en_curso' });
        }
        return r;
    });

    async function iniciar(usuario, { producto, medio, canal, visto }) {
        const metodo = Object.hasOwn(MEDIOS, medio) ? MEDIOS[medio] : null, p = d.parsear(producto);   // «constructor» no es un medio
        if (!metodo) throw fallo(400, 'MEDIO', 'Elige Mercado Pago o PayPal.');
        if (p?.tipo !== 'plan') throw fallo(400, 'PRODUCTO', 'Producto no válido');
        if (!(medio === 'paypal' ? paypal.activo() : mp.activo())) throw fallo(503, 'MEDIO_APAGADO', `${medio === 'paypal' ? 'PayPal' : 'Mercado Pago'} no está disponible en este momento. Prueba con el otro medio.`);
        // Interruptor de Mercado Pago apagado: no se abren ventanas nuevas; la que ya estaba abierta se puede terminar
        const cerrado = medio === 'mercadopago' && !!d.mercadoPagoAbierto && !(await d.mercadoPagoAbierto(usuario));
        const apagado = () => fallo(503, 'MEDIO_APAGADO', 'Mercado Pago no está disponible en este momento. Prueba con el otro medio.');
        return enTurno(usuario, async () => {
            const correo = await d.puedePagar(usuario);
            if (correo === null) throw fallo(403, 'CUENTA', 'Tu cuenta no puede hacer pagos');
            const problema = await d.validar(usuario, p, metodo);
            if (problema) throw fallo(409, 'NO_SE_PUEDE', problema);
            const cambio = d.cambioPrecio?.(p, visto); if (cambio) throw cambio;   // junto al precio que se va a cobrar, sin esperas en medio
            const usd = d.precioUsd(p, metodo), monto = medio === 'paypal' ? usd : mp.montoLocal(usd), moneda = medio === 'paypal' ? 'USD' : mp.estado().moneda;

            for (let intento = 0; intento < 3; intento++) {
                let previa = await repo.viva(usuario);
                if (previa) {
                    previa = await conciliar(previa);
                    const duda = previa.estado === 'pendiente' || previa.sinSaber;
                    if (!duda || previa.producto === p.id) frena(previa);
                    if (previa.viva && duda) {   // es de otro plan, y la tienda ya le preguntó: se suelta y se sigue revisando
                        if (cerrado) throw apagado();
                        if (previa.estado !== 'pendiente') await apagarVentana(previa);
                        await repo.cambiar(previa._id, { sinResolver: true }, ['viva']);
                    } else if (previa.viva) {
                        const misma = previa.producto === p.id && previa.medio === medio && previa.monto === monto && previa.url && +new Date(previa.expira) - +ahora() > REUSA;
                        if (misma) return { ...publico(previa), url: previa.url };
                        if (cerrado) throw apagado();
                        await apagarVentana(previa);
                        await cerrar(previa, 'cancelada');
                    }
                }
                await frenanSueltas(usuario, p.id);
                if (cerrado) throw apagado();
                const id = randomBytes(12).toString('hex'), t = +ahora();
                const c = { _id: id, usuario, viva: usuario, producto: p.id, medio, monto, moneda, usd, canal: ['publica', 'prueba'].includes(canal) ? canal : 'web',
                    // Mismo formato que el cobro con tarjeta (usuario|producto|monto|usd|neto): el aviso de Mercado Pago ya lo entiende
                    referencia: `${usuario}|${p.id}|${monto}|${usd}||${id}`, estado: 'abierta', creada: new Date(t), expira: new Date(t + DURA), revisarEn: new Date(t + 5 * 60e3) };
                if (!(await repo.crear(c))) continue;   // otra copia del servidor ganó: se mira la suya
                try {
                    const vuelta = `${d.urlApi()}/pagos/vuelta/${id}`;
                    const v = medio === 'paypal'
                        ? await paypal.crearOrdenConVuelta({ usuario, referencia: p.id, usd, descripcion: d.descripcion(p), vuelta, cancelar: `${vuelta}?no=1` })
                        : await mp.crearPreferencia({ producto: p.id, titulo: d.descripcion(p), monto, referencia: c.referencia, vuelta, correo, expira: c.expira, notificacion: d.notificacionMP?.(), idempotencia: id });
                    await repo.cambiar(id, { externo: v.id, url: v.url });
                    return { ...publico(c), url: v.url };
                } catch (e) { await cerrar(c, 'cancelada', { motivo: 'no se abrió' }); throw e.status ? e : fallo(502, 'PROVEEDOR', 'No se pudo abrir la ventana de pago. Inténtalo en un momento.'); }
            }
            throw fallo(409, 'EN_CURSO', 'Ya estamos abriendo tu pago. Espera un momento.');
        });
    }

    const mia = async (usuario, id) => {
        const c = esId(id) ? await repo.leer(id) : null;
        if (!c || c.usuario !== usuario) throw fallo(404, 'NO_ENCONTRADA', 'No encontré esa compra.');
        return c;
    };
    const estado = (usuario, id) => enTurno(usuario, async () => publico(await conciliar(await mia(usuario, id))));
    const actual = usuario => enTurno(usuario, async () => { const c = await repo.viva(usuario); return c ? publico(await conciliar(c)) : null; });
    const cancelar = (usuario, id) => enTurno(usuario, async () => {
        let c = await conciliar(await mia(usuario, id));
        if (c.viva && c.estado !== 'pendiente') {
            await apagarVentana(c);
            if (c.sinSaber) { await repo.cambiar(c._id, { cancelar: true }); c = { ...c, cancelar: true }; }
            else { await cerrar(c, 'cancelada'); c = { ...c, viva: undefined, estado: 'cancelada' }; }
        }
        return publico(c);
    });
    /** Se acaba de pagar un plan: si quedó abierta una ventana para ese mismo plan, se comprueba y se cierra ya, sin esperar la revisión. */
    const alPagarPlan = (usuario, producto) => enTurno(usuario, async () => { const c = await repo.viva(usuario); if (c?.producto === producto) await conciliar(c); })
        .catch(e => logger.warn(`[compras] cerrar lo abierto de ${producto}: ${e.message}`));
    /** Las compras vivas que nadie está mirando: si el aviso del proveedor no llegó, aquí se encienden. */
    async function revisar(n = 30) {
        let k = 0;
        for (const c of await repo.porRevisar(ahora(), n)) {
            const r = await enTurno(c.usuario, async () => conciliar((await repo.leer(c._id)) || c)).catch(e => { logger.warn(`[compras] revisar ${c._id}: ${e.message}`); return null; });
            if (r?.estado === 'aprobada') k++;
        }
        return k;
    }
    return { repo, antesDePagar, dudas, alPagarPlan, iniciar, estado, actual, cancelar, revisar, conciliar, publico };
}

const PAQUETES = { publica: 'com.lurveta.nexa.app', prueba: 'com.lurveta.nexa' };
/** La página a la que vuelve la ventana de pago. No sabe ni dice si se pagó: solo devuelve a la persona a donde estaba. `salio`: PayPal dijo que canceló; es solo una pista para preguntar ya. */
function paginaVuelta(c, salio = false, web = 'https://lurveta.com') {
    if (!c || c.canal === 'web') return { redirigir: `${web}/public/biblioteca.html?compra=${c ? c._id : ''}` };
    const enlace = `intent://compra/${c._id}${salio ? '?no=1' : ''}#Intent;scheme=lurvetanexa;package=${PAQUETES[c.canal] || PAQUETES.publica};end`;
    return { html: `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Volver a Nexa</title>
<style>body{margin:0;background:#09090B;color:#F4F1EC;font:500 20px/1.4 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;text-align:center}main{padding:24px;max-width:342px}a{display:block;margin-top:28px;padding:20px;border-radius:40px;background:#F4F1EC;color:#09090B;text-decoration:none}p{color:#9A948C;font-weight:400;font-size:17px}</style></head>
<body><main><h1 style="font-size:28px;margin:0">Vuelve a Nexa</h1><p>Ahí te digo cómo quedó tu pago.</p><a id="volver" href="${enlace}" autofocus>Volver a Nexa</a></main></body></html>`, enlace };
}

/** Para el panel: ventanas que Mercado Pago no confirmó a tiempo, con lo que hace falta para buscarlas. */
const sinConfirmar = async mongoose => {
    const M = mongoose.models.CompraVentana;
    return M ? (await M.find({ avisar: true, creada: { $gte: new Date(Date.now() - 90 * 864e5) } }).sort({ creada: -1 }).limit(20).lean()).map(c => ({ usuario: c.usuario, producto: c.producto, usd: c.usd, creado: c.creada, via: 'mp', referencia: c.referencia })) : [];
};

module.exports = { crear, sinConfirmar, repoMongo, repoMemoria, paginaVuelta, MEDIOS, VIVAS, DURA, MAX_PENDIENTE };
