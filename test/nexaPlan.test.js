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

    console.log('\nNexa · acceso y registros');
    r = await llamar('POST /nexus/plan', 'otra', { frase: 'x' });
    nota(r.c === 403, 'en la fase de prueba solo la cuenta del dueño');
    r = await llamar('POST /nexus/plan', 'jhonatan', {});
    nota(r.c === 400, 'sin frase responde 400');
    nota(registros.length > 0 && !registros.some(x => /querer|mamá|Lurveta en Google|llego tarde/.test(String(x))), 'los registros dicen el tipo de plan y el tiempo, nunca la frase');

    console.log('\nNexa · manos con acciones directas');
    const PANT = { paquete: 'com.android.settings', nodos: [{ i: 0, t: 'Pantalla', k: 1 }] };
    vistos.length = 0;
    respuesta = { accion: { tipo: 'brillo', direccion: 'bajar', nota: 'Bajando el brillo' } };
    r = await llamar('POST /nexus/manos', 'jhonatan', { tarea: 'baja el brillo', paso: 0, pantalla: PANT, acciones: P.TIPOS });
    nota(r.b.accion?.tipo === 'brillo' && /ACCIONES DIRECTAS/.test(vistos[0].mensajes[0].content), 'si la app manda su lista, manos prefiere la acción directa a abrir Ajustes', JSON.stringify(r.b));
    vistos.length = 0;
    r = await llamar('POST /nexus/manos', 'jhonatan', { tarea: 'baja el brillo', paso: 0, pantalla: PANT });
    nota(r.b.accion?.tipo === 'preguntar' && !/ACCIONES DIRECTAS/.test(vistos[0].mensajes[0].content), 'una app vieja (sin lista) nunca recibe un tipo que no conoce');
    respuesta = { accion: { tipo: 'whatsapp', contacto: 'mamá', texto: 'hola' } };
    r = await llamar('POST /nexus/manos', 'jhonatan', { tarea: 'abre el chat de mamá', paso: 0, pantalla: PANT, acciones: P.TIPOS });
    nota(r.b.accion?.tipo === 'preguntar', 'manos nunca envía, llama, publica ni apaga por su cuenta');

    console.log(`\n  ${bien} bien, ${mal} mal\n`);
    setTimeout(() => process.exit(mal ? 1 : 0), 30);
})().catch(e => { console.error(e); process.exit(1); });
