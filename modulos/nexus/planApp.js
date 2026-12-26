/**
 * nexus/planApp.js — La app pública de Nexa: quién puede usarla y qué trae cada plan de Lurveta.
 *
 * Reglas del dueño (25 dic 2026):
 *  - Los planes son los de Lurveta: una sola cuenta, un solo plan y el mismo precio. Aquí no se cobra nada.
 *  - La asistencia (leer, llamar, escribir, cámara, emergencia, recordatorios, manejar el teléfono) es gratis siempre:
 *    ninguna función con `plan: 'gratis'` se puede pasar a un plan pago, y no gasta los mensajes de conversar.
 *  - Los planes venden comodidad. Nada que no exista y esté probado se ofrece: con `existe: false` la función no sale en
 *    la lista que ve la persona y su ruta responde 404, tenga el plan que tenga.
 *  - Lo decide siempre el servidor con la cuenta guardada (modulos/derechos.js), nunca lo que diga la app.
 *
 * Se abre con NEXA_PUBLICA=1 (Railway). Sin esa variable todo queda como en la fase de prueba: solo la cuenta del dueño.
 * La app pública se presenta con el canal «publica» (cabecera X-Nexa-Canal o ?nexa_c=). Con ese canal el dueño también
 * sigue su plan, para poder probarla como cualquiera; su versión de prueba (sin canal) sigue sin límites.
 */
'use strict';
const Derechos = require('../derechos');

const PLANES = ['gratis', 'premium', 'avanzado'];
const rango = p => PLANES.indexOf(p);

// `existe`: programada y probada de punta a punta (test/nexaPlanesReal.test.js). Se pone en true en el mismo PR que la entrega, nunca antes.
// `con`: además necesita todo esto encendido, o es como si no existiera: ni se anuncia ni se puede usar.
//   - Una variable de Railway en '1'. La primera enciende el trabajo en el servidor, para la versión de prueba del dueño; la que termina
//     en _PLANES lo abre a quien tenga el plan, y también acepta solo algunas («paginas,documentos»). La segunda sola no hace nada.
//   - Con «!» delante, al revés: solo mientras esa variable no esté en '1'.
//   - Otra función de esta lista: las rutinas en varios celulares son las que arrancan solas; sin esas no hay nada que compartir.
const FUNCIONES = Object.freeze([
    // ── Asistencia: gratis siempre ──
    { id: 'voz',            plan: 'gratis', existe: true,  nombre: 'Todo por voz, diciendo «nexa» o tocando la burbuja' },
    { id: 'leer',           plan: 'gratis', existe: true,  nombre: 'Leer la pantalla, los mensajes y las notificaciones' },
    { id: 'llamar',         plan: 'gratis', existe: true,  nombre: 'Llamar, contestar y escribir mensajes' },
    { id: 'camara',         plan: 'gratis', existe: true,  nombre: 'Cámara: billetes, papeles y lo que tienes al frente' },
    { id: 'emergencia',     plan: 'gratis', existe: true,  nombre: 'Emergencia, con tus contactos y tu ubicación' },
    { id: 'recordatorios',  plan: 'gratis', existe: true,  nombre: 'Recordatorios y alarmas' },
    { id: 'telefono',       plan: 'gratis', existe: true,  nombre: 'Manejar el teléfono: apps, música, brillo, volumen y linterna' },
    { id: 'mensaje_dia',    plan: 'gratis', existe: true,  nombre: 'El mensaje del día' },
    { id: 'estafas',        plan: 'gratis', existe: true,  nombre: 'Avisos de estafa y códigos leídos en voz alta' },
    { id: 'uso_gratis',     plan: 'gratis', existe: true,  nombre: () => renglon('gratis'), con: ['NEXA_BOLSA'] },
    { id: 'lurveta_voz',    plan: 'gratis', existe: false, nombre: 'Tu Lurveta por voz' },
    // ── Premium: que se haga solo ──
    { id: 'conversar_mas',  plan: 'premium', existe: true,  nombre: 'Más conversación, con el modelo más potente', con: ['!NEXA_BOLSA'] },
    // Con «Tu uso de Nexa», cada plan dice cuántas veces el uso de Gratis. Va con otro nombre porque la app 0.7.0 trae escrito «50 mensajes cada 3 horas» para `conversar_mas`
    { id: 'uso_premium',    plan: 'premium', existe: true,  nombre: () => renglon('premium'), con: ['NEXA_BOLSA'] },
    { id: 'contesto',       plan: 'premium', existe: true,  nombre: '«Contesto por ti» en WhatsApp Business y en Lurveta' },
    { id: 'rutinas_solas',  plan: 'premium', existe: false, nombre: 'Hasta 10 rutinas que arrancan solas', tope: 10 },
    { id: 'resumen_dia',    plan: 'premium', existe: true,  nombre: 'Tu día en Lurveta, resumido sin pedirlo' },
    { id: 'comparar',       plan: 'premium', existe: true,  nombre: 'Tus publicaciones comparadas' },
    { id: 'estilos',        plan: 'premium', existe: true,  nombre: 'Estilos de burbuja y temas para el mensaje del día' },
    { id: 'paginas',        plan: 'premium', existe: true,  nombre: 'Páginas temporales, pedidas hablando', con: ['NEXA_CREACIONES', 'NEXA_CREACIONES_PLANES'] },
    { id: 'modelos_3d',     plan: 'premium', existe: true,  nombre: 'Modelos 3D que se giran y se abren por piezas', con: ['NEXA_CREACIONES', 'NEXA_CREACIONES_PLANES'] },
    { id: 'documentos',     plan: 'premium', existe: true,  nombre: 'Documentos, hojas de cálculo y presentaciones', con: ['NEXA_CREACIONES', 'NEXA_CREACIONES_PLANES'] },
    // ── Avanzado: a tu medida ──
    { id: 'rutinas_libres', plan: 'avanzado', existe: false, nombre: 'Rutinas sin tope, inventadas por ti' },
    { id: 'encargos',       plan: 'avanzado', existe: true,  nombre: 'Encargos largos: busca, compara y te cuenta', con: ['NEXA_CASA', 'NEXA_CASA_PLANES'] },
    { id: 'uso_avanzado',   plan: 'avanzado', existe: true,  nombre: () => renglon('avanzado'), con: ['NEXA_BOLSA'] },
    { id: 'dia_armado',     plan: 'avanzado', existe: true,  nombre: 'Tu día armado, con un orden propuesto' },
    { id: 'contesto_fino',  plan: 'avanzado', existe: true,  nombre: '«Contesto por ti» con horario y trato por persona' },
    { id: 'publicar_luego', plan: 'avanzado', existe: true,  nombre: 'Publicaciones programadas en Lurveta' },
    { id: 'alertas',        plan: 'avanzado', existe: true,  nombre: 'Alertas a tu medida' },
    { id: 'informe',        plan: 'avanzado', existe: true,  nombre: 'Informe semanal para creadores' },
    { id: 'varios_equipos', plan: 'avanzado', existe: true,  nombre: 'Tus rutinas en varios celulares', con: ['rutinas_solas'] },
    { id: 'primero',        plan: 'avanzado', existe: false, nombre: 'Las comodidades nuevas, antes que nadie' },
].map(({ existe, nombre, con = [], ...f }) => Object.freeze({ ...f, get nombre() { return typeof nombre === 'function' ? nombre() : nombre; }, con: Object.freeze(con), get existe() { return existe && con.every(x => encendido(x, f.id)); } })));
const renglon = plan => require('./bolsa').renglon(plan);
const PORID = new Map(FUNCIONES.map(f => [f.id, f]));
function encendido(x, id) {
    if (PORID.has(x)) return PORID.get(x).existe;
    if (x[0] === '!') return String(process.env[x.slice(1)] || '').trim() !== '1';
    const v = String(process.env[x] || '').trim();
    return v === '1' || (x.endsWith('_PLANES') && v.split(',').some(y => y.trim() === id));
}

/** El plan vigente de la cuenta. Avanzado incluye todo lo de Premium. */
function planDe(u, en) {
    if (Derechos.avanzado(u, en)) return 'avanzado';
    return Derechos.premium(u, en) ? 'premium' : 'gratis';
}
const venceDe = (u, en) => { const p = planDe(u, en); return p === 'avanzado' ? u.avanzadoHasta : p === 'premium' ? u.planHasta : null; };

/** ¿La cuenta puede usar la función? → { ok } o { ok:false, status, code, … } listo para responder. */
function puede(u, id, en) {
    const f = PORID.get(id);
    if (!f || !f.existe) return { ok: false, status: 404, code: 'NO_EXISTE', error: 'Eso todavía no lo sé hacer.' };
    if (rango(planDe(u, en)) >= rango(f.plan)) return { ok: true, funcion: f };
    const nombre = f.plan === 'avanzado' ? 'Avanzado' : 'Premium';
    return { ok: false, status: 402, code: 'PLAN', plan: f.plan, funcion: f.id, error: `${f.nombre} viene con ${nombre}. Es el mismo plan de Lurveta.` };
}

/** Lo que ve la app: el plan, hasta cuándo y solo las funciones que existen. */
function publico(u, en) {
    const plan = planDe(u, en);
    return { plan, hasta: venceDe(u, en), funciones: FUNCIONES.filter(f => f.existe).map(f => ({ id: f.id, nombre: f.nombre, plan: f.plan, incluida: rango(plan) >= rango(f.plan) })) };
}

// ── El canal y la llave general ──
const CANALES = ['prueba', 'publica'];
/** De qué versión de la app viene la petición. Sin decirlo, es la de prueba (así son todas las de antes). */
function canalDe(req) {
    const v = String((req.headers || {})['x-nexa-canal'] ?? req.query?.nexa_c ?? '').trim().toLowerCase();
    return v === 'publica' ? 'publica' : 'prueba';
}
const abierta = (env = process.env) => env.NEXA_PUBLICA === '1';
/** La marca «Beta» que muestran la app y la página de descarga. Va por defecto en esta versión; NEXA_BETA=0 la quita. */
const beta = (env = process.env) => env.NEXA_BETA === '0' ? {} : { beta: true };

/**
 * Los permisos de la app, para las rutas. `esDueno(usuario)` y `cuenta(usuario)` (los campos del plan) los pone la ruta.
 *  app()            → la app en general (asistencia): el dueño; o cualquiera con la pública abierta y su canal.
 *  con('contesto')  → además, el plan que trae esa función.
 */
function permisos({ esDueno, cuenta, env = process.env, logger }) {
    const MIO = 'Por ahora esto es solo para la cuenta del dueño de Lurveta.', CERRADA = 'La Nexa pública todavía no está abierta.';
    const falla = (res, e) => { logger?.error?.(`[nexa plan] ${e.message}`); res.status(503).json({ ok: false, code: 'PLAN_NO_DISPONIBLE', error: 'No pude comprobar tu cuenta ahora. Inténtalo en un momento.' }); };
    async function entra(req) {
        const canal = canalDe(req), dueno = await esDueno(req.usuario);
        req.nexa = { canal, dueno, sinLimites: dueno && canal === 'prueba' };
        if (dueno) return null;
        if (canal === 'publica') return abierta(env) ? null : CERRADA;
        return env.NEXA_MANOS_TODOS === '1' ? null : MIO;
    }
    const app = (texto) => async (req, res, next) => {
        let no;
        try { no = await entra(req); } catch (e) { return falla(res, e); }
        return no ? res.status(403).json({ ok: false, error: no === MIO && texto ? texto : no }) : next();
    };
    const con = id => async (req, res, next) => {
        try {
            const no = await entra(req);
            // Sin el canal público, las funciones de plan siguen siendo solo del dueño (NEXA_MANOS_TODOS no las abre)
            if (no || (!req.nexa.dueno && req.nexa.canal !== 'publica')) return res.status(403).json({ ok: false, error: no || MIO });
            if (!req.nexa.sinLimites) {
                const p = puede(await cuenta(req.usuario), id);
                if (!p.ok) { const { status, ...cuerpo } = p; return res.status(status).json(cuerpo); }
            }
        } catch (e) { return falla(res, e); }
        return next();
    };
    return { app, con };
}

/**
 * Los encargos largos (rutas/casa.js): qué límites tiene cada quien. La casa pregunta dos veces: cuando la persona encarga (`req`) y
 * cuando a su turno le toca trabajar (sin `req`), para que un plan vencido no siga gastando. null = no puede.
 *  - El dueño, en su versión de prueba: sin los límites del plan (quedan los de la casa). Con el canal público sigue su plan.
 *  - Los demás: solo por la app pública abierta y con Avanzado vigente. 30 al mes es ajustable cuando se mida el costo.
 *  - Con «Tu uso de Nexa» encendido no hay `mes`: cada encargo gasta de ahí. Apagado, `mes` es el único tope por persona.
 */
const ENCARGOS = Object.freeze({ mes: 30, espera: 3, minutos: 30, consultas: 40, centavos: 10 });
function encargos({ esDueno, cuenta, env = process.env, existe = PORID.get('encargos').existe }) {
    const puede = async (usuario, req) => {
        const publica = !!req && canalDe(req) === 'publica', suyo = await esDueno(usuario);
        if (suyo && !publica) return {};
        if (!existe || (!suyo && (!abierta(env) || (req && !publica)))) return null;
        if (planDe(await cuenta(usuario)) !== PORID.get('encargos').plan) return null;
        const { mes, ...limites } = ENCARGOS;
        return require('./bolsa').activa(env) ? limites : { mes, ...limites };
    };
    puede.existe = existe;   // apagada para todos: la ruta dice que no existe, en vez de «no está en tu plan»
    return puede;
}

/** «páginas, modelos 3D y documentos»: lo que hoy se puede crear con un plan desde la app, para los textos. '' si no hay nada abierto. */
function crea(env = process.env) {
    const l = abierta(env) ? [['paginas', 'páginas'], ['modelos_3d', 'modelos 3D'], ['documentos', 'documentos']].filter(([id]) => existe(id)).map(x => x[1]) : [];
    return l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0] || '';
}
/** ¿Está hecha y encendida? Lo que no, no se anuncia en ninguna parte. */
const existe = id => !!PORID.get(id)?.existe;
module.exports = { crea, ENCARGOS, encargos, PLANES, FUNCIONES, existe, CANALES, planDe, venceDe, puede, publico, canalDe, abierta, beta, permisos, CAMPOS: 'planHasta academyHasta avanzadoHasta' };
