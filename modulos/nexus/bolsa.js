/**
 * nexus/bolsa.js — «Tu uso de Nexa»: un solo cupo por persona, contado por lo que cuesta de verdad cada respuesta.
 *
 * APAGADA mientras NEXA_BOLSA no sea «1»: sin eso nada de aquí corre y mandan los topes por mensaje de siempre.
 *
 * Reglas del dueño (26 dic 2026):
 *  - Se cuenta en puntos: 100 = un mensaje típico con el modelo del plan. Un saludo gasta menos y un trabajo largo, más. No son Lurs:
 *    no se compran, no se retiran y no se acumulan.
 *  - Dos topes a la vez: 55 mensajes típicos cada 3 horas y 350 por semana en Gratis; 110 y 700 en Premium; 330 y 1.200 en Avanzado.
 *  - Esos números son solo de aquí: a la persona se le dice qué porcentaje le queda y cuándo se renueva, nunca cuántos mensajes
 *    (test/nexaUso.test.js lo vigila).
 *  - Páginas, modelos y documentos: lo que gasten, mínimo 150. Preguntar por lo que se ve: 170. Mano y cámara: 50 cada 10 minutos
 *    (Gratis: 10 minutos al día y ya).
 *  - La asistencia gasta la mitad y nunca más de media bolsa, para que quede con qué conversar. Cuando ya no cabe en la bolsa sigue
 *    igual, hasta US$0,60 al día por persona. Nunca se corta por haber conversado mucho.
 *  - Lo que resuelve el celular no llega aquí, así que no gasta. Lo que la IA no contestó se devuelve a la ventana y a la semana de donde
 *    salió, una sola vez; si esa ventana ya se renovó, no hay nada que devolver.
 *  - Quien ya había pagado un plan conserva lo que más le convenga (la bolsa o los topes por mensaje de antes) hasta que venza eso.
 *
 * Todo cabe en un documento por persona (colección `nexa_bolsa`), sin textos ni nada de lo que dijo. Se lee, se calcula aquí y se
 * escribe solo si nadie lo cambió en medio (`rev`), así dos mensajes a la vez no se pisan.
 */
'use strict';
const { randomUUID } = require('node:crypto');
const Derechos = require('../derechos');
const PlanApp = require('./planApp');

const activa = (env = process.env) => env.NEXA_BOLSA === '1';
const num = (v, d, min, max) => { const n = Number(v); return v != null && String(v).trim() !== '' && Number.isFinite(n) && n >= min && n <= max ? n : d; };

/** Los números, todos ajustables. Se leen en cada uso: para cambiarlos basta reiniciar el servicio. Los mensajes son típicos (100 puntos). */
function ajustes(env = process.env) {
    const plan = (n, a, b) => ({ ventana: 100 * num(env[`NEXA_BOLSA_${n}_3H`], a, 1, 1e5), semana: 100 * num(env[`NEXA_BOLSA_${n}_SEMANA`], b, 1, 1e6) });
    return {
        planes: { gratis: plan('GRATIS', 55, 350), premium: plan('PREMIUM', 110, 700), avanzado: plan('AVANZADO', 330, 1200) },
        crear: num(env.NEXA_BOLSA_CREAR_MIN, 150, 0, 1e5),
        mirar: num(env.NEXA_BOLSA_MIRAR, 170, 0, 1e5),
        asistencia: num(env.NEXA_BOLSA_ASISTENCIA, 0.5, 0, 1),               // qué parte de su precio paga
        asistenciaBolsa: num(env.NEXA_BOLSA_ASISTENCIA_MAX, 0.5, 0, 1),      // qué parte de la bolsa puede ocupar
        asistenciaDia: Math.round(1e6 * num(env.NEXA_BOLSA_ASISTENCIA_USD, 0.60, 0, 1000)),   // por fuera de la bolsa, en millonésimas de dólar
        manoGratis: num(env.NEXA_BOLSA_MANO_GRATIS, 10, 0, 1440),            // minutos al día
        mano: num(env.NEXA_BOLSA_MANO, 50, 0, 1e5),                          // puntos cada 10 minutos
    };
}

// ── Lo que cuesta ──
const PRECIOS = [[/120b/, .33, .71], [/20b/, .17, .36], [/./, .80, 4]];   // US$ por millón (entrada, salida), Groq dic 2026; lo desconocido se cuenta como lo más caro
const microUsd = (modelo, u) => { const [, e, s] = PRECIOS.find(p => p[0].test(String(modelo || 'x'))); return Math.ceil((u?.entrada || 0) * e + (u?.salida || 0) * s); };
const LIGERO = 'openai/gpt-oss-20b', POTENTE = 'openai/gpt-oss-120b', modeloDe = plan => (plan === 'gratis' ? LIGERO : POTENTE);
const TIPICO = Object.freeze({ entrada: 3700, salida: 350 });             // medido el 26 dic 2026 con las instrucciones reales
const puntosDe = (micro, plan) => Math.max(1, Math.ceil(micro / microUsd(modeloDe(plan), TIPICO) * 100));

// ── Las ventanas: las mismas de antes, en hora de Colombia (derechos.js) ──
const [V3, SEM] = Derechos.NEXA_PREMIUM, DIA = { ms: 864e5, desfase: V3.desfase };
const cual = (w, t) => Math.floor((t - w.desfase) / w.ms), finDe = (w, k) => new Date((k + 1) * w.ms + w.desfase);
const EXPIRA = { chat: 15 * 60e3, mirar: 15 * 60e3, ayuda: 15 * 60e3, imagen: 15 * 60e3, crear: 8 * 3600e3, cambio: 8 * 3600e3 };   // una reserva que nadie cerró (el servidor se cayó) se devuelve sola. Una creación sin cupo de IA espera en la fila más de 3 horas (ESPERAS en rutas/creaciones.js): si venciera antes, saldría gratis
const APARTA = { chat: 100, pagina: 310, modelo: 160, documento: 225 };   // lo que suele gastar cada cosa; al terminar se ajusta a lo real

/** El documento puesto al día: ventanas nuevas en cero y reservas olvidadas devueltas. */
function alDia(doc, t) {
    const de = (x, k, cero) => (x && x.k === k ? { ...cero, ...x } : { k, ...cero });
    const e = { v: de(doc?.v, cual(V3, t), { p: 0, a: 0, m: 0 }), s: de(doc?.s, cual(SEM, t), { p: 0, a: 0, m: 0 }), d: de(doc?.d, cual(DIA, t), { u: 0, mano: 0, ids: [] }), r: [...(doc?.r || [])] };
    for (const r of [...e.r]) if (r.hasta <= t) quitar(e, r);
    return e;
}
const sumar = (e, r, signo) => {
    for (const [w, k] of [[e.v, r.vk], [e.s, r.sk]]) if (w.k === k) { w.p = Math.max(0, w.p + signo * r.p); if (r.a) w.a = Math.max(0, w.a + signo * r.p); if (r.m) w.m = Math.max(0, w.m + signo); }
    if (e.d.k === r.dk) e.d.u = Math.max(0, e.d.u + signo * (r.u || 0));
};
const poner = (e, r) => { sumar(e, r, 1); e.r.push(r); };
const quitar = (e, r) => { sumar(e, r, -1); e.r = e.r.filter(x => x.id !== r.id); };
const queda = (e, l) => Math.min(l.ventana - e.v.p, l.semana - e.s.p);
/** Una ayuda: lo que cabe en su media bolsa va en puntos y lo demás se cuenta en dinero, para el tope del día. */
function repartir(e, l, a, puntos, micro) {
    const p = Math.max(0, Math.min(puntos, l.ventana - e.v.p, l.semana - e.s.p, Math.floor(l.ventana * a.asistenciaBolsa) - e.v.a, Math.floor(l.semana * a.asistenciaBolsa) - e.s.a));
    return { p, u: puntos > 0 ? Math.round(micro * (puntos - p) / puntos) : 0 };
}

// ── Dónde se guarda ──
function repoMongo(mongoose = require('mongoose')) {
    const C = () => mongoose.connection.collection('nexa_bolsa'); let listo = false;
    const indice = () => { if (listo) return; listo = true; C().createIndex({ expira: 1 }, { expireAfterSeconds: 0 }).catch(() => { listo = false; }); };
    return {
        lee: usuario => C().findOne({ _id: usuario }),
        /** true si lo escribió; false si alguien lo cambió primero. */
        async pon(usuario, rev, e) {
            indice(); const d = { ...e, _id: usuario, rev: (rev || 0) + 1, expira: new Date(Date.now() + 60 * 864e5) };
            if (rev) return (await C().replaceOne({ _id: usuario, rev }, d)).matchedCount === 1;
            try { await C().insertOne(d); return true; } catch (x) { if (x.code === 11000) return false; throw x; }
        },
        /** Desde cuándo rige la bolsa: la primera vez que se usó. */
        async inicio(t) { const r = await C().findOneAndUpdate({ _id: '*inicio' }, { $setOnInsert: { fecha: new Date(t) } }, { upsert: true, returnDocument: 'after' }); return +(r?.value || r).fecha; },
        /** Los días de plan que compró desde entonces: esos ya van solo con la bolsa. */
        async diasDesde(usuario, t) {
            const f = await mongoose.connection.collection(mongoose.models.LiveTx?.collection.name || 'livetxes').find({ tipo: 'plan', estado: { $ne: 'revertida' }, acreditada: { $ne: false }, fecha: { $gte: new Date(t) }, $or: [{ destinatario: usuario }, { usuario, destinatario: { $in: ['', null] } }] }, { projection: { planId: 1, planDias: 1 } }).toArray();
            return f.reduce((n, x) => n + (require('../vigenciasPremium').datos({ planAcademy: false, ...x })?.dias || 0), 0);
        },
    };
}
function repoMemoria() {
    const L = new Map(); let desde = null;
    return { L, async lee(u) { return structuredClone(L.get(u) || null); }, async pon(u, rev, e) { if ((L.get(u)?.rev || 0) !== (rev || 0)) return false; L.set(u, structuredClone({ ...e, _id: u, rev: (rev || 0) + 1 })); return true; }, async inicio(t) { return desde ??= t; }, async diasDesde() { return 0; } };
}
let repo = null, ahora = Date.now, inicio = null;
const R = () => (repo ||= repoMongo());
/** Solo para las pruebas: otra base y otro reloj. */
function usar(o = {}) { repo = o.repo || null; ahora = o.ahora || Date.now; inicio = null; }

/** Lee, calcula con `f(estado)` y guarda; si alguien escribió en medio, empieza otra vez. `f` devuelve null para no guardar nada. */
async function cambiar(usuario, f) {
    for (let i = 0; i < 25; i++) {
        const doc = await R().lee(usuario), e = alDia(doc, ahora()), r = f(e);
        if (r == null) return null;
        if (await R().pon(usuario, doc?.rev, e)) return r;
        await new Promise(k => setTimeout(k, 3 + Math.random() * 12 * (i + 1)));
    }
    throw new Error('la bolsa está ocupada');
}
const nueva = (e, tipo, plan, p, mas = {}) => { const t = ahora(), r = { id: randomUUID(), tipo, plan, p, vk: e.v.k, sk: e.s.k, dk: e.d.k, hasta: t + EXPIRA[tipo], ...mas }; poner(e, r); return r.id; };

/** Hasta cuándo conserva los topes de antes quien ya había pagado, o 0. Los días que compre después no cuentan. */
async function conserva(usuario, u) {
    const hasta = Derechos.premiumHasta(u); if (!hasta) return 0;
    const fijo = Date.parse(process.env.NEXA_BOLSA_DESDE || ''); inicio ??= Number.isFinite(fijo) ? fijo : await R().inicio(ahora());
    const h = +new Date(hasta) - await R().diasDesde(usuario, inicio) * 864e5;
    return h > ahora() ? h : 0;
}
/** Al arrancar con la bolsa encendida: deja anotado desde cuándo rige. */
const empezar = () => R().inicio(ahora());
const antes = e => e.v.m < V3.max && e.s.m < SEM.max;

// ── Lo que usan las rutas ──
/** Un mensaje (chat, tutor de Academy, ayudas del editor) o una pregunta por lo que ve (`tipo: 'mirar'`). → { via: 'bolsa', id, plan, potente } o null */
async function conversar(usuario, u, tipo = 'chat') {
    const plan = PlanApp.planDe(u), a = ajustes(), l = a.planes[plan], p = tipo === 'mirar' ? a.mirar : APARTA.chat, m = tipo === 'chat' ? { m: 1 } : {};
    const ya = id => id && { via: 'bolsa', id, plan, potente: plan !== 'gratis' };
    const id = await cambiar(usuario, e => (queda(e, l) > 0 ? nueva(e, tipo, plan, p, m) : null));
    if (id || tipo !== 'chat' || plan === 'gratis' || !(await conserva(usuario, u))) return ya(id);
    return ya(await cambiar(usuario, e => (antes(e) ? nueva(e, tipo, plan, p, m) : null)));
}
/** Una página, un modelo o un documento. `que`: su grupo; con `cambio`, corregir uno que ya existe (sin mínimo). → id o null */
async function crear(usuario, u, que, cambio = false) {
    const plan = PlanApp.planDe(u), a = ajustes(), l = a.planes[plan];
    return cambiar(usuario, e => (queda(e, l) >= Math.min(a.crear, l.ventana) ? nueva(e, cambio ? 'cambio' : 'crear', plan, Math.max(a.crear, APARTA[que] || 0)) : null));
}
/** Cuándo alcanzará para una creación si ahora no alcanza: al renovarse lo que está lleno. → fecha o null */
async function vuelve(usuario, u) {
    const a = ajustes(), l = a.planes[PlanApp.planDe(u)], e = alDia(await R().lee(usuario), ahora()), hace = Math.min(a.crear, l.ventana);
    const llenas = [[V3, e.v, l.ventana], [SEM, e.s, l.semana]].filter(([, x, max]) => max - x.p < hace).map(([w, x]) => +finDe(w, x.k));
    return llenas.length ? new Date(Math.max(...llenas)) : null;
}
/** Un encargo largo gasta mientras trabaja: se suma lo de cada paso, sin cortarlo a la mitad. */
async function gastar(usuario, u, micro) {
    if (!(micro > 0)) return;
    const p = puntosDe(micro, PlanApp.planDe(u)); return cambiar(usuario, e => { e.v.p += p; e.s.p += p; return { p, vk: e.v.k, sk: e.s.k }; });
}
/** Lo que gastó un encargo que no trajo nada vuelve a la ventana y a la semana de donde salió. `l`: lo que devolvió `gastar`. */
async function devolver(usuario, l = []) { const x = l.filter(r => r?.p > 0); if (x.length) await cambiar(usuario, e => { for (const r of x) sumar(e, { p: r.p, vk: r.vk, sk: r.sk }, -1); return true; }); }
const hayUso = async (usuario, u) => queda(alDia(await R().lee(usuario), ahora()), ajustes().planes[PlanApp.planDe(u)]) > 0;

/** La asistencia. → id, o null si ya pasó el tope del día por fuera de la bolsa. */
async function ayudar(usuario, u, imagen = false) {
    const plan = PlanApp.planDe(u), a = ajustes(), l = a.planes[plan], micro = imagen ? 3500 : 480;   // lo que suele costar
    return cambiar(usuario, e => {
        const x = repartir(e, l, a, Math.round((imagen ? a.mirar : puntosDe(micro, plan)) * a.asistencia), micro);
        return x.u > 0 && e.d.u + x.u > a.asistenciaDia ? null : nueva(e, imagen ? 'imagen' : 'ayuda', plan, x.p, { u: x.u, a: 1 });
    });
}
/** Cierra una reserva con lo que costó de verdad. `micro` manda; si no, `uso` con el modelo del plan. Cerrarla dos veces no hace nada. */
async function liquidar(usuario, id, { uso, micro } = {}) {
    if (!id) return null;
    const a = ajustes();
    return cambiar(usuario, e => {
        const r = e.r.find(x => x.id === id); if (!r) return null;
        const l = a.planes[r.plan], real = micro ?? (uso && (uso.entrada || uso.salida) ? microUsd(modeloDe(r.plan), uso) : null);
        quitar(e, r);
        const fin = { ...r };
        if (real != null) {
            if (r.a) Object.assign(fin, repartir(e, l, a, Math.max(1, Math.round((r.tipo === 'imagen' ? a.mirar : puntosDe(real, r.plan)) * a.asistencia)), real));
            else if (r.tipo !== 'mirar') fin.p = r.tipo === 'crear' ? Math.max(a.crear, puntosDe(real, r.plan)) : puntosDe(real, r.plan);
        }
        sumar(e, fin, 1);
        return { puntos: fin.p };
    });
}
/** La IA no contestó: vuelve a la ventana y a la semana de donde salió. */
const soltar = (usuario, id) => (id ? cambiar(usuario, e => { const r = e.r.find(x => x.id === id); if (!r) return null; quitar(e, r); return true; }) : null);

/** Minutos de mano y cámara. `id` evita contar dos veces el mismo aviso. → { puede, minutos, incluidos?, quedan? } */
async function mano(usuario, u, { minutos, id, asistencia = false }) {
    const plan = PlanApp.planDe(u), a = ajustes(), l = a.planes[plan], gratis = plan === 'gratis';
    if (asistencia) return { puede: true, asistencia: true };
    return cambiar(usuario, e => {
        const d = e.d, ya = d.ids.includes(id), hay = gratis ? d.mano < a.manoGratis : queda(e, l) > 0;
        if (!ya && hay) { d.mano += minutos; d.ids = [...d.ids.slice(-39), id]; if (!gratis) { const p = Math.round(a.mano * minutos / 10); e.v.p += p; e.s.p += p; } }
        return { puede: ya || hay, minutos: d.mano, ...(gratis ? { incluidos: a.manoGratis, quedan: Math.max(0, a.manoGratis - d.mano) } : {}) };
    });
}

/** Porcentaje que queda: nunca 0 si todavía hay algo, ni 100 si ya gastó. */
const parte = (hay, max) => (hay <= 0 ? 0 : Math.max(1, Math.min(100, Math.floor(100 * hay / max))));
/** El que se acaba primero: al que le queda menos, contado en lo mismo. Si empatan, el que tarda más en renovarse. */
const elPrimero = l => l.reduce((a, b) => (b.hay < a.hay || (b.hay === a.hay && b.reinicio > a.reinicio) ? b : a));
/** Todo lo de una persona, con los números de adentro (`mensajes`, `deMensajes`, `conserva.quedan`). Para mostrar, `publico`. */
async function estado(usuario, u) {
    const plan = PlanApp.planDe(u), a = ajustes(), l = a.planes[plan], e = alDia(await R().lee(usuario), ahora());
    const limite = (w, x, max) => ({ id: w.id, nombre: w.nombre, queda: parte(max - x.p, max), hay: Math.max(0, max - x.p), mensajes: Math.max(0, Math.ceil((max - x.p) / 100)), deMensajes: Math.round(max / 100), reinicio: finDe(w, x.k) });
    const limites = [limite(V3, e.v, l.ventana), limite(SEM, e.s, l.semana)], h = plan === 'gratis' ? 0 : await conserva(usuario, u);
    // Quien ya había pagado y gastó lo nuevo sigue con lo que compró: mientras le quede, eso es lo que se muestra
    const antes = h ? [[V3, e.v], [SEM, e.s]].map(([w, x]) => ({ id: w.id, hay: Math.max(0, w.max - x.m), queda: parte(w.max - x.m, w.max), reinicio: finDe(w, x.k) })) : null;
    const uno = limites.some(x => !x.hay) && antes?.every(x => x.hay) ? elPrimero(antes) : elPrimero(limites), primero = { id: uno.id, queda: uno.queda, reinicio: uno.reinicio };
    return { nombre: 'Tu uso de Nexa', plan, queda: primero.queda, primero, limites,
        mano: plan === 'gratis' ? { minutosDia: a.manoGratis, quedan: Math.max(0, a.manoGratis - e.d.mano) } : { puntosCada10: a.mano },
        ...(h ? { conserva: { hasta: new Date(h), quedan: Math.max(0, Math.min(V3.max - e.v.m, SEM.max - e.s.m)) } } : {}) };
}

/** Lo que sale del servidor: porcentajes y horas, sin ningún número de mensajes. `primero` es el que se acaba antes. */
const publico = s => ({ nombre: s.nombre, plan: s.plan, queda: s.queda, primero: s.primero, limites: s.limites.map(({ id, nombre, queda, reinicio }) => ({ id, nombre, queda, reinicio })),
    mano: s.plan === 'gratis' ? s.mano : {}, ...(s.conserva ? { conserva: { hasta: s.conserva.hasta } } : {}) });
/** «hoy a las 3:00 p. m.», «mañana a las 12:00 a. m.», «el lunes a las 12:00 a. m.», en hora de Colombia. */
function cuando(d, desde = ahora()) {
    const de = x => cual(DIA, +x), n = de(d) - de(desde), hora = new Date(d).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' });
    return `${n <= 0 ? 'hoy' : n === 1 ? 'mañana' : 'el ' + new Date(d).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', weekday: 'long' })} a la${/^1:/.test(hora) ? '' : 's'} ${hora}`;
}
/** Lo que Nexa contesta cuando le preguntan cuánto queda. */
function frase({ primero: p }) {
    const de = p.id === 'semana' ? 'esta semana' : 'estas 3 horas';
    return `${p.queda ? `Te queda ${p.queda} % de` : 'Se acabó'} tu uso de Nexa de ${de}. Se renueva ${cuando(p.reinicio)}.`;
}
/** ¿Está preguntando cuánto le queda de su uso de Nexa? Solo si no puede ser otra cosa: «cuánto me queda de batería» no entra. */
const COSA = '(?:uso|cupo|limite|consumo|cuota)', NEXA = '(?: (?:de|en|con|contigo|para) ?nexa| contigo)?', FIN = '(?: (?:hoy|ahora|para hoy|esta semana|de la semana|por favor|todavia|disponibles?|gratis|por usar))*$';
const PIDE = [`cuant[oa]s? (?:${COSA}|mensajes|preguntas|consultas)${NEXA} (?:me quedan?|nos quedan?|tengo|puedo (?:usar|hacer|mandar))${NEXA}`, `cuant[oa]s? (?:me|nos) quedan? (?:de |del )?(?:mi |el )?(?:${COSA}${NEXA}|nexa)`, `(?:que|cual) (?:porcentaje|porciento)(?: de)?(?: mi)?(?: ${COSA})?${NEXA} (?:me queda|tengo)${NEXA}`,
    `(?:cuando|a que hora) (?:se )?(?:me )?(?:renueva|reinicia|vuelve|recarga)n? (?:(?:mi|el|tu) )?(?:${COSA}|mensajes)${NEXA}`, `(?:como va|cual es|dime|muestrame|ver) (?:mi|el) (?:${COSA})(?: de| en) nexa`].map(p => new RegExp(`^(?:(?:oye|hola|nexa|y|dime|sabes) )*${p}${FIN}`));
const pregunta = t => { const q = String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').replace(/ +/g, ' ').trim(); return q.length < 90 && PIDE.some(p => p.test(q)); };

/** Lo que hay que saber antes de pagar un plan mayor: lo gastado esta semana también cuenta en él. → { premium?, avanzado? }, o null. */
async function alSubir(usuario, u) {
    if (!activa()) return null;
    try {
        const plan = PlanApp.planDe(u), a = ajustes().planes, usado = alDia(await R().lee(usuario), ahora()).s.p, r = {};
        if (usado < 100) return null;
        for (const [p, nombre] of [['premium', 'Premium'], ['avanzado', 'Avanzado']]) {
            if (PlanApp.PLANES.indexOf(p) > PlanApp.PLANES.indexOf(plan)) r[p] = `Lo que ya usaste de Nexa esta semana también cuenta en ${nombre}: te quedará el ${parte(a[p].semana - usado, a[p].semana)} % de la semana, y el lunes vuelve a estar completo.`;
        }
        return Object.keys(r).length ? r : null;
    } catch (_) { return null; }   // si no se puede leer, el pago no se frena por esto
}

// ── La asistencia, alrededor de una ruta: abrir antes de la IA, anotar lo que contestó y cerrar al final ──
async function abrir(req, u, { imagen = false, logger } = {}) {
    try { const id = await ayudar(req.usuario, u, imagen); if (!id) return false; req.bolsa = { id, micro: 0, veces: 0 }; }
    catch (e) { logger?.error?.(`[nexa bolsa] ${e.message}`); }   // si la base falla, la ayuda sigue: nunca se corta por la cuenta
    return true;
}
const anotar = (req, modelo, uso) => { if (req.grupo && uso) require('./grupos').anotar(req, microUsd(modelo, uso)); if (req.bolsa && uso) { req.bolsa.micro += microUsd(modelo, uso); req.bolsa.veces++; } };
async function cerrar(req, logger) {
    const b = req.bolsa; if (!b) return; req.bolsa = null;
    try { await (b.veces ? liquidar(req.usuario, b.id, { micro: b.micro }) : soltar(req.usuario, b.id)); } catch (e) { logger?.error?.(`[nexa bolsa] ${e.message}`); }
}

/** Cómo se cuenta en los textos (planes, avisos y lo que Nexa sabe de sí misma). */
/** Cuántas veces el uso de Gratis trae un plan: { ventana, semana }. El 6 de Avanzado es solo cada 3 horas. */
const veces = plan => { const { planes } = ajustes(), r = k => Math.round(10 * planes[plan][k] / planes.gratis[k]) / 10; return { ventana: r('ventana'), semana: r('semana') }; };
/** El renglón de cada plan, con las palabras del dueño (26 dic 2026). Se mide por consumo: no hay un número de mensajes que decir. */
function renglon(plan) {
    if (plan === 'gratis') return 'Uso de Nexa para conversar. Se renueva cada 3 horas, con límite semanal';
    const v = veces(plan).ventana, n = v.toLocaleString('es-CO');
    return plan === 'premium' ? `${v === 2 ? 'El doble de uso' : `${n} veces el uso`} de Nexa cada 3 horas, con límite semanal` : `${n} veces el uso de Gratis cada 3 horas, con límite semanal`;
}
/** Lo mismo, dentro de una frase. */
const texto = (plan = 'premium') => (plan === 'gratis' ? 'un uso de Nexa que se renueva cada 3 horas, con límite semanal' : renglon(plan).replace(/^E/, 'e'));

module.exports = { publico, cuando, frase, pregunta, veces, renglon, vuelve, activa, ajustes, microUsd, puntosDe, LIGERO, conversar, crear, gastar, devolver, hayUso, ayudar, liquidar, soltar, mano, estado, alSubir, abrir, anotar, cerrar, texto, conserva, empezar, usar, repoMongo, repoMemoria };
