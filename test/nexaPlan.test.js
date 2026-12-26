/**
 * Nexa entiende la frase entera: POST /nexus/plan (contrato de apps/nexa-android).
 * Groq simulado: se prueba la validación de lo que devuelve el modelo con las frases reales del dueño.
 * Autónomo: `node test/nexaPlan.test.js`.
 */
'use strict';
process.env.OWNER_EMAIL = 'dueno@lurveta.test';
delete process.env.NEXA_MANOS_TODOS;
const mongoose = require('mongoose');
const llm = require('../modulos/nexus/llm');
require('../modulos/limites').permitir = async () => true;   // sin Mongo: los topes se prueban en nexaBlindaje.test.js
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };
const cadena = v => { const c = { select: () => c, sort: () => c, limit: () => c, lean: async () => v, then: (a, b) => Promise.resolve(v).then(a, b) }; return c; };
mongoose.models.Juego = mongoose.models.Juego || { findById: () => cadena(null) };
const P = require('../modulos/nexus/plan');
const M = require('../rutas/nexusManos');
const TODAS = new Set(P.TIPOS);

const rutas = {}, registros = [];
const app = { get: (r, ...f) => { rutas['GET ' + r] = f; }, post: (r, ...f) => { rutas['POST ' + r] = f; } };
const Usuario = { findOne: f => cadena({ usuario: f.usuario, email: f.usuario === 'jhonatan' ? 'dueno@lurveta.test' : 'otro@x.test' }) };
M.registrar(app, { verificarToken: (q, r, n) => n(), Usuario, logger: { info: x => registros.push(x), warn: x => registros.push(x), error: x => registros.push(x) } });
async function llamar(clave, usuario, body = {}) {
    const res = { c: 200, b: null, status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; } };
    const f = rutas[clave]; const req = { usuario, body, params: {} };
    let i = 0; const next = async () => { const fn = f[++i]; if (fn) await fn(req, res, next); };
    await f[0](req, res, next); return res;
}
const vistos = [];
let respuesta = null;
llm.disponible = () => true;
llm.completar = async o => { vistos.push(o); const v = typeof respuesta === 'function' ? respuesta(o) : respuesta; return v === null ? null : { modelo: 'oss-20b', uso: { entrada: 1000, salida: 40 }, mensaje: { content: typeof v === 'string' ? v : JSON.stringify(v) } }; };

(async () => {
    console.log('\nNexa · las frases reales de hoy');
    const casos = [
        ['entra a WhatsApp Business y entra al chat de mamá', { pasos: [{ tipo: 'chat', contacto: 'mamá', app: 'whatsapp business' }] }, p => p.pasos[0].tipo === 'chat' && p.pasos[0].app === 'whatsapp business' && p.pasos[0].contacto === 'mamá'],
        ['abre Lurveta en Google', { pasos: [{ tipo: 'buscar', texto: 'Lurveta', donde: 'google' }] }, p => p.pasos[0].tipo === 'buscar' && p.pasos[0].donde === 'google'],
        ['bájale el brillo', { pasos: [{ tipo: 'brillo', direccion: 'bajar' }] }, p => p.pasos[0].tipo === 'brillo' && p.pasos[0].direccion === 'bajar'],
        ['apaga solo la pantalla del celular nada más', { pasos: [{ tipo: 'bloquear' }] }, p => p.pasos.length === 1 && p.pasos[0].tipo === 'bloquear'],
        ['busca querer querernos y pon el primer video', { pasos: [{ tipo: 'video', texto: 'querer querernos', app: 'youtube' }] }, p => p.pasos[0].tipo === 'video' && p.pasos[0].texto === 'querer querernos'],
    ];
    for (const [frase, modelo, ok] of casos) {
        respuesta = modelo;
        const r = await llamar('POST /nexus/plan', 'jhonatan', { frase, acciones: P.TIPOS });
        nota(r.c === 200 && r.b.ok && ok(r.b) && !r.b.improvisar, `«${frase}» → ${r.b.pasos?.map(x => x.tipo).join(' + ')}`, JSON.stringify(r.b));
    }
    const pantallas = [
        ['nexa qué estoy viendo?', { pasos: [{ tipo: 'pantalla', modo: 'describir' }] }, 'describir'],
        ['¿qué dice ahí?', { pasos: [{ tipo: 'pantalla', modo: 'leer' }] }, 'leer'],
        ['¿quién me escribió?', { pasos: [{ tipo: 'pantalla', modo: 'describir' }] }, 'describir'],
        ['tradúceme esto', { pasos: [{ tipo: 'pantalla', modo: 'traducir', idioma: 'español' }] }, 'traducir'],
    ];
    for (const [frase, modelo, modo] of pantallas) {
        respuesta = modelo;
        const r = await llamar('POST /nexus/plan', 'jhonatan', { frase, acciones: P.TIPOS });
        nota(r.b.pasos?.[0]?.tipo === 'pantalla' && r.b.pasos[0].modo === modo && !r.b.charla, `«${frase}» → pantalla (${modo}), no charla`, JSON.stringify(r.b));
    }
    const sis = vistos[0].mensajes[0].content;
    nota(casos.every(([f]) => sis.includes(f)), 'las cinco frases están de ejemplo en las instrucciones del modelo');
    nota(['¿qué estoy viendo?', '¿qué dice ahí?', '¿quién me escribió?', 'tradúceme esto'].every(f => sis.includes(f)) && /son pantalla, NO charla/.test(sis), 'las preguntas naturales sobre la pantalla van a pantalla, no a charla');
    nota(vistos[0].temperatura === 0 && vistos[0].rapido === true && vistos[0].maxTokens <= 300 && vistos[0].json === true, 'modelo rápido, temperatura 0, hasta 300 tokens, JSON');

    console.log('\nNexa · lo que el plan nunca hace solo');
    let p = P.validarPlan({ pasos: [{ tipo: 'whatsapp', contacto: 'mamá', texto: 'hola' }] }, TODAS, 'entra a WhatsApp Business y entra al chat de mamá');
    nota(p.improvisar && !p.pasos.length, 'entrar al chat nunca se vuelve enviar un mensaje (o sticker): el plan no se ejecuta');
    p = P.validarPlan({ pasos: [{ tipo: 'apagar' }] }, TODAS, 'apaga solo la pantalla del celular nada más');
    nota(p.pasos[0]?.tipo === 'bloquear', '«apaga solo la pantalla del celular» se queda en bloquear aunque el modelo diga apagar');
    p = P.validarPlan({ pasos: [{ tipo: 'apagar', modo: 'reiniciar' }] }, TODAS, 'reinicia el celular');
    nota(p.pasos[0]?.tipo === 'apagar' && p.pasos[0].modo === 'reiniciar', '«reinicia el celular» sí pasa (la app confirma en voz alta)');
    p = P.validarPlan({ pasos: [{ tipo: 'apagar' }] }, TODAS, 'apágalo ya');
    nota(p.improvisar, 'apagar sin nombrar el celular no pasa');
    p = P.validarPlan({ pasos: [{ tipo: 'llamar', contacto: 'Juan' }] }, TODAS, 'abre el chat de Juan');
    nota(p.improvisar, 'llamar sin que la frase lo pida no pasa');
    p = P.validarPlan({ pasos: [{ tipo: 'whatsapp', contacto: 'Juan', texto: 'llego tarde' }] }, TODAS, 'mándale a Juan que llego tarde');
    nota(p.pasos[0]?.tipo === 'whatsapp', '«mándale a Juan que llego tarde» sí envía');
    p = P.validarPlan({ pasos: [{ tipo: 'publicar', orden: 'x' }] }, TODAS, 'abre Lurveta');
    nota(p.improvisar, 'publicar sin que la frase lo pida no pasa');
    p = P.validarPlan({ pasos: [{ tipo: 'tocar', x: 10, y: 20 }] }, TODAS, 'toca ahí');
    nota(p.improvisar, 'nada de coordenadas: tocar necesita el texto del botón');
    p = P.validarPlan({ pasos: [{ tipo: 'borrar_todo' }] }, TODAS, 'x');
    nota(p.improvisar, 'un tipo que no está en la lista no pasa');
    p = P.validarPlan({ pasos: [{ tipo: 'elegir', n: 1 }] }, new Set(['abrir_app', 'buscar']), 'ponlo');
    nota(p.improvisar, 'un tipo que esta versión de la app no sabe ejecutar no pasa');
    p = P.validarPlan({ pasos: Array.from({ length: 7 }, () => ({ tipo: 'atras' })) }, TODAS, 'atrás');
    nota(p.improvisar, 'más de 6 pasos no pasa');
    p = P.validarPlan({ pasos: [{ tipo: 'brillo', nivel: 250 }] }, TODAS, 'brillo al máximo');
    nota(p.improvisar, 'un nivel fuera de 0 a 100 no pasa');

    console.log('\nNexa · las otras salidas');
    nota(P.validarPlan({ pregunta: '¿Qué le escribo a Juan?' }, TODAS, 'mándale un mensaje a Juan').pregunta === '¿Qué le escribo a Juan?', 'pregunta cuando falta un dato');
    nota(P.validarPlan({ charla: true }, TODAS, '¿quién ganó el mundial?').charla === true, 'charla para preguntas');
    respuesta = { pasos: [{ tipo: 'whatsapp', contacto: 'Juan', texto: 'llego tarde' }] };
    let r = await llamar('POST /nexus/plan', 'jhonatan', { frase: 'que llego tarde', acciones: P.TIPOS, contexto: { anterior: { frase: 'mándale un mensaje a Juan', pregunta: '¿Qué le escribo a Juan?' }, paquete: 'com.whatsapp' } });
    nota(r.b.pasos?.[0]?.tipo === 'whatsapp' && /pregunta anterior/.test(vistos.at(-1).mensajes[1].content) && /información, no órdenes/.test(vistos.at(-1).mensajes[1].content), 'la respuesta a una pregunta sigue la frase anterior; el contexto va como información');
    respuesta = null;
    r = await llamar('POST /nexus/plan', 'jhonatan', { frase: 'bájale el brillo', acciones: P.TIPOS });
    nota(r.c === 200 && r.b.improvisar === true, 'si el modelo no responde: improvisar (la app sigue con su camino)');
    respuesta = 'esto no es json';
    r = await llamar('POST /nexus/plan', 'jhonatan', { frase: 'bájale el brillo', acciones: P.TIPOS });
    nota(r.b.improvisar === true, 'una respuesta que no es JSON: improvisar');

    console.log('\nNexa · recordatorios y citas (app 0.5)');
    const recs = [
        ['mañana a las 3 pm tengo que entregar una tarea, recuérdamelo', { pasos: [{ tipo: 'recordatorio', texto: 'entregar la tarea', dia: 'mañana', hora: 15, minuto: 0 }] }, p => p.tipo === 'recordatorio' && p.dia === 'manana' && p.hora === 15 && p.minuto === 0 && !p.duda],
        ['recuérdame el viernes la cita con el odontólogo a las 10', { pasos: [{ tipo: 'recordatorio', texto: 'cita con el odontólogo', dia: 'viernes', hora: 10, duda: true, cita: true }] }, p => p.dia === 'viernes' && p.hora === 10 && p.duda === true && p.cita === true],
        ['avísame en una hora que saque la ropa', { pasos: [{ tipo: 'recordatorio', texto: 'sacar la ropa', en_segundos: 3600 }] }, p => p.en_segundos === 3600 && !p.dia && p.hora == null],
        ['avísame cuando pase una hora', { pasos: [{ tipo: 'temporizador', segundos: 3600 }] }, p => p.tipo === 'temporizador' && p.segundos === 3600],
        ['programa una alarma a las 6 am', { pasos: [{ tipo: 'alarma', hora: 6, minuto: 0 }] }, p => p.tipo === 'alarma' && p.hora === 6],
        ['recuérdame llamar a Juan', { pasos: [{ tipo: 'recordatorio', texto: 'llamar a Juan' }] }, p => p.tipo === 'recordatorio' && p.hora == null && !p.dia],
        ['¿qué tengo mañana?', { pasos: [{ tipo: 'agenda', dia: 'manana' }] }, p => p.tipo === 'agenda' && p.dia === 'manana'],
        ['cancela lo de la tarea', { pasos: [{ tipo: 'recordatorio_quitar', texto: 'la tarea' }] }, p => p.tipo === 'recordatorio_quitar' && p.texto === 'la tarea'],
    ];
    for (const [frase, modelo, ok] of recs) {
        respuesta = modelo;
        const r = await llamar('POST /nexus/plan', 'jhonatan', { frase, acciones: P.TIPOS });
        nota(r.b.pasos?.length === 1 && ok(r.b.pasos[0]), `«${frase}» → ${r.b.pasos?.map(x => x.tipo).join(' + ') || JSON.stringify(r.b)}`, JSON.stringify(r.b));
    }
    const sisR = vistos.at(-1).mensajes[0].content;
    nota(recs.every(([f]) => sisR.includes(f)) && /NO calcules fechas/.test(sisR), 'con la app 0.5 las frases van de ejemplo y el modelo no calcula fechas');
    respuesta = { pasos: [{ tipo: 'recordatorio', texto: 'entregar la tarea', dia: 'manana', hora: 15 }] };
    const ACC04 = P.TIPOS.filter(t => !P.SOLO_05.includes(t));
    let r4 = await llamar('POST /nexus/plan', 'jhonatan', { frase: 'mañana a las 3 pm tengo que entregar una tarea', acciones: ACC04 });
    nota(r4.b.improvisar === true && !/recordatorio\{/.test(vistos.at(-1).mensajes[0].content), 'la app 0.4 (sin recordatorio en su lista) nunca lo recibe ni lo ve en las instrucciones');
    r4 = await llamar('POST /nexus/plan', 'jhonatan', { frase: 'mañana a las 3 pm tengo que entregar una tarea' });
    nota(r4.b.improvisar === true, 'sin lista de acciones tampoco: solo una app que dice que sabe guardarlos');
    nota(['manana', 'pasado', 'miercoles', 'sabado', '2027-01-15'].every(d => P.diaDicho(d)) && P.diaDicho('Mañana') === 'manana' && P.diaDicho('pasado mañana') === 'pasado' && P.diaDicho('Miércoles') === 'miercoles', 'el día se copia como se dijo (con o sin tildes), nunca calculado');
    nota(!P.diaDicho('2027-02-30') && !P.diaDicho('dentro de un rato') && !P.diaDicho('2027-13-01'), 'fechas imposibles o días inventados no pasan');
    let pr = P.validarPlan({ pasos: [{ tipo: 'recordatorio', texto: 'x', hora: 24 }] }, TODAS, 'x');
    nota(pr.improvisar, 'hora fuera de 0 a 23 no pasa');
    pr = P.validarPlan({ pasos: [{ tipo: 'recordatorio', texto: 'x', en_segundos: 604801 }] }, TODAS, 'x');
    nota(pr.improvisar, 'más de una semana con en_segundos no pasa');
    pr = P.validarPlan({ pasos: [{ tipo: 'recordatorio', texto: 'x', en_segundos: 60, dia: 'hoy', hora: 3 }] }, TODAS, 'x');
    nota(pr.pasos[0] && pr.pasos[0].en_segundos === 60 && pr.pasos[0].dia === undefined && pr.pasos[0].hora === undefined, 'con en_segundos el día y la hora se descartan');
    pr = P.validarPlan({ pasos: [{ tipo: 'recordatorio', texto: '' , dia: 'hoy' }] }, TODAS, 'x');
    nota(pr.improvisar, 'un recordatorio sin texto no pasa');
    pr = P.validarPlan({ pasos: [{ tipo: 'recordatorio', texto: 'x'.repeat(400) }] }, TODAS, 'x');
    nota(pr.pasos[0]?.texto.length === 200, 'el texto se corta a 200 caracteres');
    pr = P.validarPlan({ pasos: [{ tipo: 'recordatorio', texto: 'x', duda: true }] }, TODAS, 'x');
    nota(pr.pasos[0] && pr.pasos[0].duda === undefined, '«duda» solo va con una hora');


    console.log('\nNexa · mensajes, ubicación y rutinas (app 0.5)');
    const cinco = [
        ['léeme lo de mamá', { pasos: [{ tipo: 'mensajes', de: 'mamá' }] }, p => p.tipo === 'mensajes' && p.de === 'mamá'],
        ['¿quién me escribió por Business?', { pasos: [{ tipo: 'mensajes', app: 'whatsapp business' }] }, p => p.tipo === 'mensajes' && p.app === 'whatsapp business'],
        ['respóndele que ya voy', { pasos: [{ tipo: 'responder', texto: 'ya voy' }] }, p => p.tipo === 'responder' && p.texto === 'ya voy'],
        ['¿dónde estoy?', { pasos: [{ tipo: 'ubicacion' }] }, p => p.tipo === 'ubicacion'],
        ['llévame a la casa caminando', { pasos: [{ tipo: 'navegar', destino: 'casa', modo: 'caminando' }] }, p => p.tipo === 'navegar' && p.destino === 'casa' && p.modo === 'caminando'],
        ['buenas noches', { pasos: [{ tipo: 'rutina', nombre: 'buenas noches' }] }, p => p.tipo === 'rutina' && !p.pasos],
        ['cuando diga modo clase, silencia y baja el brillo', { pasos: [{ tipo: 'rutina', nombre: 'modo clase', pasos: [{ tipo: 'volumen', nivel: 0 }, { tipo: 'brillo', direccion: 'bajar' }] }] }, p => p.tipo === 'rutina' && p.pasos?.length === 2 && p.pasos[0].tipo === 'volumen'],
    ];
    for (const [frase, modelo, ok] of cinco) {
        respuesta = modelo;
        const b = await P.planear({ frase, acciones: P.TIPOS });   // directo: el límite por minuto de la ruta ya se probó arriba
        nota(b.pasos?.length === 1 && ok(b.pasos[0]), `«${frase}» → ${b.pasos?.map(x => x.tipo).join(' + ') || JSON.stringify(b)}`, JSON.stringify(b));
    }
    const sis5 = vistos.at(-1).mensajes[0].content;
    nota(/«¿quién me escribió\?»,\n  «¿qué me mandaron\?», «léeme lo de mamá» → mensajes/.test(sis5) && !/«¿qué es esto\?», «¿quién me escribió\?»/.test(sis5), 'con la 0.5, «¿quién me escribió?» lee los mensajes en vez de describir la pantalla');
    respuesta = { pasos: [{ tipo: 'pantalla', modo: 'describir' }] };
    await P.planear({ frase: '¿quién me escribió?', acciones: ACC04 });
    const sis4 = vistos.at(-1).mensajes[0].content;
    nota(/«¿qué es esto\?», «¿quién me escribió\?»/.test(sis4) && !/mensajes\{|navegar\{|rutina\{|responder\{|ubicacion:/.test(sis4), 'la 0.4 no ve las acciones nuevas y sigue mandando «¿quién me escribió?» a pantalla');
    pr = P.validarPlan({ pasos: [{ tipo: 'responder', texto: 'ya voy' }] }, TODAS, 'léeme lo de mamá');
    nota(pr.improvisar, 'responder solo pasa si la frase pide responder o decir algo');
    pr = P.validarPlan({ pasos: [{ tipo: 'rutina', nombre: 'x', pasos: [{ tipo: 'whatsapp', contacto: 'mamá', texto: 'hola' }] }] }, TODAS, 'cuando diga x, mándale hola a mamá');
    nota(pr.improvisar, 'una rutina nunca envía mensajes (ni llama, publica o apaga)');
    pr = P.validarPlan({ pasos: [{ tipo: 'rutina', nombre: 'x', pasos: [{ tipo: 'rutina', nombre: 'y' }] }] }, TODAS, 'x');
    nota(pr.improvisar, 'una rutina no contiene otra rutina');
    pr = P.validarPlan({ pasos: [{ tipo: 'rutina', nombre: 'x', pasos: Array.from({ length: 7 }, () => ({ tipo: 'linterna', estado: 'apagar' })) }] }, TODAS, 'x');
    nota(pr.improvisar, 'una rutina tiene hasta 6 pasos');
    pr = P.validarPlan({ pasos: [{ tipo: 'navegar', destino: '' }] }, TODAS, 'llévame');
    nota(pr.improvisar, 'navegar sin destino no pasa');

    console.log('\nNexa · WhatsApp en la 0.6 (pregúntale, saludo, aquí, tal cual)');
    const ACC = P.TIPOS;
    respuesta = { pasos: [{ tipo: 'whatsapp', contacto: 'mamita', modo: 'pregunta', texto: 'cómo está' }] };
    let b6 = await P.planear({ frase: 'pregúntale a mamita cómo está', acciones: ACC, version: '0.6.0' });
    nota(b6.pasos[0]?.modo === 'pregunta' && b6.pasos[0].texto === 'cómo está' && /modo\?: pregunta\|saludo/.test(vistos.at(-1).mensajes[0].content) && vistos.at(-1).mensajes[0].content.includes('pregúntale a mamita cómo está'), '«pregúntale a mamita cómo está» → whatsapp con modo pregunta (app 0.6)', JSON.stringify(b6));
    b6 = await P.planear({ frase: 'pregúntale a mamita cómo está', acciones: ACC, version: '0.5.2' });
    nota(b6.improvisar && !/modo\?: pregunta/.test(vistos.at(-1).mensajes[0].content), 'la 0.5 nunca recibe «modo» (mandaría «cómo está» crudo): improvisa como hoy');
    b6 = await P.planear({ frase: 'pregúntale a mamita cómo está', acciones: ACC });
    nota(b6.improvisar, 'sin versión, igual que la 0.5');
    respuesta = { pasos: [{ tipo: 'whatsapp', destino: 'aquí', texto: 'ya voy' }] };
    b6 = await P.planear({ frase: 'escríbele aquí que ya voy', acciones: ACC, version: '0.6.0' });
    nota(b6.pasos[0]?.destino === 'aqui' && !b6.pasos[0].contacto, '«escríbele aquí…» → destino aqui, sin contacto');
    respuesta = { pasos: [{ tipo: 'whatsapp', contacto: 'Juan', texto: 'llego 8:15', literal: true }] };
    b6 = await P.planear({ frase: 'mándale a Juan este mensaje: llego 8:15', acciones: ACC, version: '0.6.0' });
    nota(b6.pasos[0]?.literal === 'si' && b6.pasos[0].texto === 'llego 8:15', '«este mensaje: …» → literal "si"');
    pr = P.validarPlan({ pasos: [{ tipo: 'whatsapp', contacto: 'mamá', modo: 'pregunta', texto: 'cómo está' }] }, new Set([...TODAS, P.V06]), 'abre el chat de mamá');
    nota(pr.improvisar, 'en la 0.6 tampoco: abrir un chat nunca se vuelve un envío');
    pr = P.validarPlan({ pasos: [{ tipo: 'whatsapp', modo: 'pregunta', texto: 'x' }] }, new Set([...TODAS, P.V06]), 'pregúntale x');
    nota(pr.improvisar, 'sin contacto solo vale el chat que está a la vista (destino aqui)');
    nota(P.esV06('0.6.0') && P.esV06('1.2') && !P.esV06('0.5.9') && !P.esV06('') && !P.esV06('x0.6'), 'la versión se lee bien');

    console.log('\nNexa · pulir un recado (POST /nexus/redactar)');
    respuesta = { texto: 'Nati, si te parece lo del sábado, avísame.' };
    r = await llamar('POST /nexus/redactar', 'jhonatan', { dicho: 'dile a nati que si le parece lo del sábado pues que me avise', trato: 'tu' });
    nota(r.c === 200 && r.b.ok && r.b.texto === 'Nati, si te parece lo del sábado, avísame.', 'pule el recado en una frase', JSON.stringify(r.b));
    const sisR6 = vistos.at(-1);
    nota(/no agregues promesas, horas, fechas, cifras/.test(sisR6.mensajes[0].content) && /TRATO: tú/.test(sisR6.mensajes[1].content) && sisR6.rapido && sisR6.maxTokens <= 120, 'modelo rápido, sin agregar nada que él no dijo, con el trato');
    respuesta = { texto: '¿Usted va a venir mañana a las 3?' };
    r = await llamar('POST /nexus/redactar', 'jhonatan', { dicho: 'pregúntele a don Luis si viene mañana', trato: 'usted', tipo: 'pregunta' });
    nota(r.b.ok === false && r.b.code === 'NO_REDACTADO', 'si el modelo agrega una hora que él no dijo, no se usa (la app pregunta como hoy)');
    respuesta = { texto: 'Te quiero mucho ❤️' };
    r = await llamar('POST /nexus/redactar', 'jhonatan', { dicho: 'dile a mamá que la quiero mucho' });
    nota(r.b.ok === false, 'sin emojis que él no dijo');
    respuesta = { texto: 'Mira esto: https://x.co' };
    r = await llamar('POST /nexus/redactar', 'jhonatan', { dicho: 'dile a Juan que mire esto' });
    nota(r.b.ok === false, 'sin enlaces');
    respuesta = { texto: 'Don Luis, ¿viene mañana?' };
    r = await llamar('POST /nexus/redactar', 'jhonatan', { dicho: 'pregúntele a don Luis si viene mañana', trato: 'usted', tipo: 'pregunta' });
    nota(r.b.ok && r.b.texto === 'Don Luis, ¿viene mañana?' && /TRATO: usted/.test(vistos.at(-1).mensajes[1].content), 'pregunta con usted');
    respuesta = null;
    r = await llamar('POST /nexus/redactar', 'jhonatan', { dicho: 'dile a Ana que ya llegué' });
    nota(r.b.ok === false && r.b.code === 'NO_REDACTADO', 'si el modelo no responde, ok:false');
    r = await llamar('POST /nexus/redactar', 'jhonatan', {});
    nota(r.c === 400, 'sin lo dicho responde 400');
    r = await llamar('POST /nexus/redactar', 'otra', { dicho: 'x' });
    nota(r.c === 403, 'solo la cuenta del dueño en la fase de prueba');

    console.log('\nNexa · tono «Más tierna» en la app');
    const C = require('../modulos/nexus/cerebro');
    nota(/«Más tierna»/.test(C.sistema({ usuario: 'jhonatan', contexto: { pestana: 'app' } })) && !/«Más tierna»/.test(C.sistema({ usuario: 'jhonatan', contexto: { pestana: 'biblioteca' } })) && !/«Más tierna»/.test(C.sistema({ usuario: null })), 'el chat de la app usa el tono que eligió; la web sigue igual');

    console.log('\nNexa · acceso y registros');
    r = await llamar('POST /nexus/plan', 'otra', { frase: 'x' });
    nota(r.c === 403, 'en la fase de prueba solo la cuenta del dueño');
    r = await llamar('POST /nexus/plan', 'jhonatan', {});
    nota(r.c === 400, 'sin frase responde 400');
    nota(registros.length > 0 && !registros.some(x => /querer|mamá|Lurveta en Google|llego tarde|tarea|odontólogo|ropa|ya voy|casa|modo clase|sábado|Nati|nati|don Luis|quiero/.test(String(x))), 'los registros dicen el tipo de plan y el tiempo, nunca la frase');

    console.log('\nNexa · manos con acciones directas');
    const PANT = { paquete: 'com.android.settings', nodos: [{ i: 0, t: 'Pantalla', k: 1 }] };
    vistos.length = 0;
    respuesta = { accion: { tipo: 'brillo', direccion: 'bajar', nota: 'Bajando el brillo' } };
    r = await llamar('POST /nexus/manos', 'jhonatan', { tarea: 'baja el brillo', paso: 0, pantalla: PANT, acciones: P.TIPOS });
    nota(r.b.accion?.tipo === 'brillo' && /ACCIONES DIRECTAS/.test(vistos[0].mensajes[0].content), 'si la app manda su lista, manos prefiere la acción directa a abrir Ajustes', JSON.stringify(r.b));
    vistos.length = 0;
    r = await llamar('POST /nexus/manos', 'jhonatan', { tarea: 'baja el brillo', paso: 0, pantalla: PANT });
    nota(r.b.accion?.tipo === 'preguntar' && r.b.accion.atascado === true && !/ACCIONES DIRECTAS/.test(vistos[0].mensajes[0].content), 'una app vieja (sin lista) nunca recibe un tipo que no conoce');
    respuesta = { accion: { tipo: 'whatsapp', contacto: 'mamá', texto: 'hola' } };
    r = await llamar('POST /nexus/manos', 'jhonatan', { tarea: 'abre el chat de mamá', paso: 0, pantalla: PANT, acciones: P.TIPOS });
    nota(r.b.accion?.tipo === 'preguntar' && r.b.accion.atascado === true && !r.b.accion.contacto, 'manos nunca envía, llama, publica ni apaga por su cuenta');

    console.log(`\n  ${bien} bien, ${mal} mal\n`);
    setTimeout(() => process.exit(mal ? 1 : 0), 30);
})().catch(e => { console.error(e); process.exit(1); });
