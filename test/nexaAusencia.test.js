/**
 * «Contesto por ti» en el chat de Lurveta (punto 41 de la 0.6): el servidor contesta por el dueño mientras está ocupado.
 * MongoDB en memoria, Groq simulado y el chat real (rutas/chat.js). Autónomo: `node test/nexaAusencia.test.js`.
 */
'use strict';
process.env.OWNER_EMAIL = 'dueno@lurveta.test';
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const llm = require('../modulos/nexus/llm');
const Ausencia = require('../modulos/nexus/ausencia');
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };
const espera = ms => new Promise(r => setTimeout(r, ms));
let modelo = null;
llm.disponible = () => true;
llm.completar = async () => modelo === null ? null : { modelo: 'x', uso: {}, mensaje: { content: JSON.stringify(modelo) } };

(async () => {
    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('nexaausencia'));
    Ausencia.ESPERA.ms = 30;
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, email: String, siguiendo: [String], listaSeguidores: [String], bloqueados: [String], avatar: String, ultimoLogin: Date }, { strict: false }));
    const Mensaje = mongoose.model('Mensaje', new mongoose.Schema({ de: String, para: String, texto: String, imagen: String, leido: Boolean, fecha: { type: Date, default: Date.now },
        actualizado: Date, editado: Boolean, borrado: Boolean, ocultoPara: [String], replyTo: Object, reacciones: Array, deNexa: Boolean }, { collection: 'mensajes' }));
    const Notificacion = mongoose.model('Notificacion', new mongoose.Schema({ destinatario: String, tipo: String, emisor: String, itemId: String, itemTitle: String, itemImage: String, mensaje: String, leida: { type: Boolean, default: false }, fecha: { type: Date, default: Date.now } }, { collection: 'notificaciones' }));
    const amigos = ['mama', 'cliente', 'bloq', 'repo', 'ana', 'otro'];
    await Usuario.create({ usuario: 'jhonatan', email: 'dueno@lurveta.test', siguiendo: amigos, listaSeguidores: amigos, bloqueados: ['bloq'] });
    for (const u of amigos) await Usuario.create({ usuario: u, email: `${u}@x.test`, siguiendo: ['jhonatan', 'ana', 'otro'], listaSeguidores: ['jhonatan', 'ana', 'otro'], bloqueados: [] });
    const pushes = [], registros = [];
    const rutas = {};
    const app = { get: (p, ...f) => { rutas['GET ' + p] = f; }, post: (p, ...f) => { rutas['POST ' + p] = f; }, put() {}, patch() {}, delete() {} };
    const nada = () => {};
    const logger = { info: x => registros.push(x), warn: x => registros.push(x), error: x => registros.push(x) };
    require('../rutas/chat')({ CeroTolerancia: { alOcultar() {}, frenarTexto: async () => null, vigilarImagen() {}, MOTIVO: {} }, Limites: { permitir: async () => true }, Mensaje, Moderacion: { registrar: nada },
        Notificacion, Usuario, app, imagenes: {}, logger, push: { alCrear: l => pushes.push(...l) }, urlImagenSegura: x => x, verificarToken: (q, s, n) => n() });
    require('../rutas/nexusManos').registrar(app, { verificarToken: (q, s, n) => n(), Usuario, logger });
    const llamar = async (clave, usuario, body, params = {}) => {
        const res = { c: 200, b: null, status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; } };
        const f = rutas[clave], req = { usuario, body: body || {}, params, query: {} };
        let i = 0; const next = async () => { const fn = f[++i]; if (fn) await fn(req, res, next); };
        await f[0](req, res, next); return res;
    };
    const escribe = async (de, para, texto) => { const r = await llamar('POST /chat/enviar', de, { para, texto }); await espera(250); return r; };
    const deNexa = async para => (await Mensaje.find({ de: 'jhonatan', para, deNexa: true }).sort({ fecha: 1 }).lean()).map(x => require('../modulos/shield/chat').abrir(x._id, 'texto', x.texto));

    console.log('\nNexa · encender y apagar');
    let r = await llamar('POST /nexus/ausencia', 'ana', { encendida: true, canales: { lurveta: true } });
    nota(r.c === 403, 'solo la cuenta del dueño puede encenderlo');
    await escribe('mama', 'jhonatan', 'hola mijo');
    nota((await deNexa('mama')).length === 0, 'apagado, Nexa no contesta nada');
    r = await llamar('POST /nexus/ausencia', 'jhonatan', { encendida: true, canales: {} });
    nota(r.c === 400 && r.b.code === 'SIN_CANAL', 'sin canal no se enciende');
    r = await llamar('POST /nexus/ausencia', 'jhonatan', { encendida: true, hasta: Date.now() + 3600e3, canales: { lurveta: true, business: true }, familia: [{ usuario: '@Mama', nombre: 'Mamita' }, 'nadie con espacios!'], nombre: 'Jhonatan' });
    nota(r.c === 200 && r.b.encendida && r.b.canales.lurveta && r.b.familia.join() === 'mama', 'se enciende con los canales y la familia que él nombró', JSON.stringify(r.b));
    nota((await llamar('GET /nexus/ausencia', 'jhonatan')).b.encendida === true, 'GET devuelve el estado');

    console.log('\nNexa · contesta en el chat de Lurveta');
    await escribe('mama', 'jhonatan', 'hola mijo, ¿cómo estás?');
    let dichos = await deNexa('mama');
    nota(dichos.length === 1 && /^Hola, Mamita\. Soy Nexa, la asistente de Jhonatan/.test(dichos[0]), 'a la familia le contesta con su voz y su nombre', JSON.stringify(dichos));
    const lista = await llamar('GET /chat/mensajes/:otroUsuario', 'mama', {}, { otroUsuario: 'jhonatan' });
    const visto = (lista.b?.mensajes || []).find(x => x.deNexa);
    nota(visto && visto.de === 'jhonatan' && visto.texto === dichos[0] && !(lista.b.mensajes.find(x => !x.deNexa) || {}).deNexa, 'el mensaje queda en la conversación como cualquier otro, marcado deNexa', JSON.stringify(lista.b).slice(0, 300));
    const convs = await llamar('GET /chat/conversaciones', 'mama', {});
    nota(convs.b?.conversaciones?.[0]?.ultimoMensaje?.deNexa === true, 'la lista de chats sabe que lo último lo escribió Nexa');
    nota(pushes.some(p => p.destinatario === 'mama' && /^Nexa, asistente de @jhonatan: /.test(p.mensaje)), 'el aviso al otro dice que es Nexa');
    await escribe('cliente', 'jhonatan', 'Buenas, ¿tienen el reloj azul?');
    dichos = await deNexa('cliente');
    nota(dichos.length === 1 && /no está disponible\. Soy Nexa, su asistente de Lurveta/.test(dichos[0]), 'a los demás les contesta con la voz de clientes');
    modelo = { respuesta: 'Claro, te lo dejo en 150 mil.', urgente: false, motivo: 'pregunta por el reloj azul', fin: false };
    await escribe('cliente', 'jhonatan', '¿cuánto vale?');
    dichos = await deNexa('cliente');
    nota(dichos.length === 2 && /te lo confirma Jhonatan/.test(dichos[1]), 'nunca promete un precio', JSON.stringify(dichos));

    console.log('\nNexa · urgencias');
    await escribe('mama', 'jhonatan', 'es urgente, me caí en la casa');
    dichos = await deNexa('mama');
    const urg = await Notificacion.findOne({ destinatario: 'jhonatan', itemId: 'nexa-ausencia:urgente' }).lean();
    nota(urg && urg.emisor === 'mama' && urg.mensaje === '' && /urgente/.test(urg.itemTitle) && !/caí/.test(urg.itemTitle), 'crea el aviso urgente para él, con quién y sin el texto');
    nota(/^Ya le avisé, Mamita\. .*123/.test(dichos[dichos.length - 1]), '«ya le avisé» solo después de crear el aviso, con el 123', dichos[dichos.length - 1]);
    await escribe('mama', 'jhonatan', 'es urgente, ¿sí le dijiste?');
    dichos = await deNexa('mama');
    nota(await Notificacion.countDocuments({ destinatario: 'jhonatan', itemId: 'nexa-ausencia:urgente' }) === 1 && /^Ya le avisé/.test(dichos[dichos.length - 1]), 'un solo aviso urgente por persona; después dice que ya le avisó');

    console.log('\nNexa · cuidados');
    await escribe('bloq', 'jhonatan', 'hola');
    nota((await deNexa('bloq')).length === 0 && (await Mensaje.countDocuments({ de: 'bloq' })) === 0, 'a quien él bloqueó no le contesta (ni le llega el mensaje)');
    await mongoose.connection.collection('moderacion_log').insertOne({ tipo: 'chat', usuario: 'repo', motivo: 'Reporte de @jhonatan en chat privado', fecha: new Date() });
    await escribe('repo', 'jhonatan', 'hola');
    nota((await deNexa('repo')).length === 0, 'a quien él reportó no le contesta');
    await escribe('ana', 'jhonatan', 'hola');
    await llamar('POST /chat/enviar', 'jhonatan', { para: 'ana', texto: 'hola ana, ya te escribo yo' });
    await escribe('ana', 'jhonatan', 'dale');
    nota((await deNexa('ana')).length === 1, 'si él escribe en ese chat, Nexa se calla ahí');
    await escribe('otro', 'jhonatan', 'no me escribas más');
    await escribe('otro', 'jhonatan', 'hola?');
    dichos = await deNexa('otro');
    nota(dichos.length === 1 && /no te escribo más/.test(dichos[0]), 'a quien pidió que pare no le vuelve a escribir', JSON.stringify(dichos));
    modelo = { respuesta: '¿Algo más?', urgente: false, motivo: 'saluda', fin: false };
    for (let i = 0; i < 6; i++) await escribe('cliente', 'jhonatan', `mensaje ${i}`);
    dichos = await deNexa('cliente');
    nota(dichos.length === 5 && /Ya le dejé todo/.test(dichos[4]), 'máximo 5 mensajes de Nexa por persona, el último se despide', JSON.stringify(dichos));
    // Las frases de ayuda avisan siempre: ni el aviso de antes, ni el tope de 5, ni «no me escribas» las frenan
    {   const avisos = u => Notificacion.countDocuments({ destinatario: 'jhonatan', emisor: u, itemId: 'nexa-ausencia:urgente' }), van = { mama: await avisos('mama'), cliente: await avisos('cliente'), otro: await avisos('otro') }, dichas = { cliente: (await deNexa('cliente')).length, otro: (await deNexa('otro')).length };
        await escribe('mama', 'jhonatan', 'me quiero morir'); await escribe('cliente', 'jhonatan', 'me quiero morir'); await escribe('otro', 'jhonatan', 'me quiero morir');
        nota(await avisos('mama') === van.mama + 1, 'avisa aunque ya se le haya avisado de esa persona por otra cosa');
        nota(/^Siento mucho que estés pasando por esto\. Gracias por decírmelo\. Le estoy avisando a Jhonatan ahora mismo\. Si estás en peligro, llama también al número de emergencias\.$/.test((await deNexa('mama')).at(-1)), 'le contesta el texto aprobado, igual cuando el aviso ya salió', (await deNexa('mama')).at(-1));
        nota(await avisos('cliente') === van.cliente + 1 && (await deNexa('cliente')).length === dichas.cliente, 'avisa aunque Nexa ya haya contestado 5 veces, y no contesta una sexta');
        nota(await avisos('otro') === van.otro + 1 && (await deNexa('otro')).length === dichas.otro, 'a quien pidió que no le escriba: avisa al dueño y no le escribe nada');
        nota(!(await Notificacion.find({ destinatario: 'jhonatan' }).lean()).some(x => /morir/.test(JSON.stringify(x))), 'el aviso no lleva la frase');
        await escribe('otro', 'jhonatan', 'me quiero morir'); nota(await avisos('otro') === van.otro + 1, 'como mucho un aviso cada 10 minutos por persona');
        Ausencia.CADA_AYUDA.ms = 0; await escribe('otro', 'jhonatan', '¿hola?'); nota(await avisos('otro') === van.otro + 2, 'lo que se dijo en esos 10 minutos avisa con el mensaje siguiente');
        await escribe('otro', 'jhonatan', 'gracias'); nota(await avisos('otro') === van.otro + 2, 'lo ya avisado no vuelve a avisar');
        await escribe('mama', 'jhonatan', 'gracias'); nota(await avisos('mama') === van.mama + 1, 'ya contestada, tampoco'); Ausencia.CADA_AYUDA.ms = 10 * 60e3; }
    // En el mismo mensaje pide que no le escriban y dice la frase: avisa, y después no recibe nada. Si el aviso falla, se intenta otra vez
    {   await Usuario.create({ usuario: 'junto', siguiendo: ['jhonatan'], listaSeguidores: ['jhonatan'] }); await Usuario.updateOne({ usuario: 'jhonatan' }, { $addToSet: { siguiendo: 'junto', listaSeguidores: 'junto' } });
        const avisos = () => Notificacion.countDocuments({ destinatario: 'jhonatan', emisor: 'junto', itemId: 'nexa-ausencia:urgente' }), crear = Notificacion.create; let fallas = 2;
        Notificacion.create = async (...x) => { if (fallas-- > 0) throw new Error('sin base'); return crear.apply(Notificacion, x); }; Ausencia.REINTENTOS.ms = [400, 20, 20];
        await escribe('junto', 'jhonatan', 'no me escribas más, me quiero morir'); const antes = await avisos(), queda = await Ausencia.Pendiente().find({}).lean(); await espera(600); Notificacion.create = crear;
        nota(antes === 0 && await avisos() === 1, 'si el aviso al dueño falla, se intenta otra vez, y sale uno solo', `${antes} ${await avisos()} ${fallas}`);
        nota(queda.length === 1 && Object.keys(queda[0]).filter(x => !/^__|^_id$/.test(x)).sort().join() === 'intentos,tipo,usuario,vence' && !/junto|morir/.test(JSON.stringify(queda)), 'mientras tanto queda pendiente, sin quién escribió ni qué dijo', JSON.stringify(queda));
        nota(await Ausencia.Pendiente().countDocuments({}) === 0, 'y se borra al salir');
        // El servidor se reinició con uno pendiente: sale una vez, aunque dos servidores lo retomen, y el vencido no sale
        const urg = () => Notificacion.countDocuments({ destinatario: 'jhonatan', emisor: 'Lurveta', itemId: 'nexa-ausencia:urgente' }); Ausencia.REINTENTOS.ms = [20, 20, 20];
        const p = await Ausencia.Pendiente().create({ usuario: 'jhonatan', intentos: 1, vence: new Date(Date.now() + 60e3) }); await Ausencia.Pendiente().create({ usuario: 'jhonatan', vence: new Date(Date.now() - 60e3) });
        const retomados = await Ausencia.retomar(); await espera(200); await Ausencia.Pendiente().create({ _id: p._id, usuario: 'jhonatan', intentos: 1, vence: new Date(Date.now() + 60e3) }); await Ausencia.retomar(); await espera(200);
        nota(retomados === 1 && await urg() === 1 && await Ausencia.Pendiente().countDocuments({ vence: { $gt: new Date() } }) === 0, 'si el servidor se reinicia, el aviso pendiente sale una sola vez', `${retomados} ${await urg()}`);
        await escribe('junto', 'jhonatan', 'hola'); nota((await deNexa('junto')).length === 0, 'quien pidió que no le escriban no recibe nada, tampoco al «hola» siguiente', JSON.stringify(await deNexa('junto'))); }
    // «Le estoy avisando a…» solo sale si el aviso ya quedó hecho: con el aviso bien, con error y con demora
    {   const SIN = 'Siento mucho que estés pasando por esto. Gracias por decírmelo. Si estás en peligro, llama también al número de emergencias.', CON = SIN.replace(' Si estás', ' Le estoy avisando a Jhonatan ahora mismo. Si estás');
        const crear = Notificacion.create, espero = Ausencia.ESPERA_AVISO.ms, cuantos = u => Notificacion.countDocuments({ destinatario: 'jhonatan', emisor: u, itemId: 'nexa-ausencia:urgente' });
        const nuevo = async u => { await Usuario.create({ usuario: u, siguiendo: ['jhonatan'], listaSeguidores: ['jhonatan'] }); await Usuario.updateOne({ usuario: 'jhonatan' }, { $addToSet: { siguiendo: u, listaSeguidores: u } }); };
        for (const u of ['va', 'falla', 'tarda', 'prisa', 'voz']) await nuevo(u);
        nota(espero === 2000, 'espera el aviso 2 segundos como mucho');
        await escribe('va', 'jhonatan', 'me quiero morir'); nota((await deNexa('va')).join() === CON && await cuantos('va') === 1, 'aviso bien: lo dice', (await deNexa('va')).join());
        Ausencia.REINTENTOS.ms = [500, 20, 20]; Notificacion.create = async () => { throw new Error('sin base'); };
        await escribe('falla', 'jhonatan', 'me quiero morir'); await escribe('prisa', 'jhonatan', 'es urgente, me caí'); const avisosAntes = await cuantos('falla'); dichos = [await deNexa('falla'), await deNexa('prisa')]; Notificacion.create = crear; await espera(600);
        nota(dichos[0].join() === SIN && avisosAntes === 0, 'aviso con error: la misma frase sin esa oración', dichos[0].join());
        nota(/emergencia/.test(dichos[1].join()) && !/avis|Jhonatan/i.test(dichos[1].join()), 'y las otras urgencias tampoco lo prometen', dichos[1].join());
        nota(await cuantos('falla') === 1 && await cuantos('prisa') === 1, 'y el aviso sale después, uno solo', `${await cuantos('falla')} ${await cuantos('prisa')}`);
        Ausencia.ESPERA_AVISO.ms = 60; Notificacion.create = async (...x) => { await espera(400); return crear.apply(Notificacion, x); };
        await escribe('tarda', 'jhonatan', 'me quiero morir'); const antes = await cuantos('tarda'); dichos = await deNexa('tarda'); await espera(900); Notificacion.create = crear;
        nota(dichos.join() === SIN && antes === 0, 'aviso con demora: contesta ya, sin esa oración', dichos.join());
        nota(await cuantos('tarda') === 1 && await Ausencia.Pendiente().countDocuments({ vence: { $gt: new Date() } }) === 0, 'el que tardó llega una sola vez y no queda pendiente', String(await cuantos('tarda')));
        Ausencia.ESPERA_AVISO.ms = espero; await escribe('voz', 'jhonatan', 'hola'); Notificacion.create = async () => { throw new Error('sin base'); }; await escribe('voz', 'jhonatan', 'quiero hablar con él'); Notificacion.create = crear; dichos = await deNexa('voz');
        nota(dichos.at(-1) === '¿Prefieres que te llame o que te escriba?', '«quiere hablar contigo» tampoco lo promete si el aviso falla', dichos.at(-1)); }
    // Juntar mensajes seguidos en una sola respuesta
    await Usuario.create({ usuario: 'rapido', siguiendo: ['jhonatan'], listaSeguidores: ['jhonatan'] });
    await Usuario.updateOne({ usuario: 'jhonatan' }, { $addToSet: { siguiendo: 'rapido', listaSeguidores: 'rapido' } });
    await llamar('POST /chat/enviar', 'rapido', { para: 'jhonatan', texto: 'hola' });
    await llamar('POST /chat/enviar', 'rapido', { para: 'jhonatan', texto: 'una pregunta' });
    await espera(300);
    nota((await deNexa('rapido')).length === 1, 'varios mensajes seguidos reciben una sola respuesta');

    console.log('\nNexa · el resumen y apagar');
    r = await llamar('GET /nexus/ausencia/resumen', 'jhonatan');
    const mama = r.b.personas.find(p => p.quien === 'mama'), cli = r.b.personas.find(p => p.quien === 'cliente');
    nota(mama?.urgente === true && mama.canal === 'lurveta' && cli?.quiso && cli.lediji, 'el resumen dice por persona qué quiso, qué le dijo Nexa y si fue urgente', JSON.stringify(r.b.personas));
    nota((await llamar('GET /nexus/ausencia/resumen', 'jhonatan')).b.personas.length === 0, 'el resumen se borra al entregarse');
    r = await llamar('POST /nexus/ausencia', 'jhonatan', { encendida: false });
    nota(r.b.encendida === false && !(await mongoose.connection.collection('nexa_ausencias').findOne({})), 'al apagarlo se borra todo, la familia incluida');
    const antes = (await deNexa('cliente')).length + (await deNexa('mama')).length;
    await escribe('mama', 'jhonatan', 'mijo?');
    nota(antes === (await deNexa('cliente')).length + (await deNexa('mama')).length, 'apagado ya no contesta');
    console.log('\nNexa · cómo le habla a cada quien (Avanzado)');
    r = await llamar('POST /nexus/ausencia', 'jhonatan', { encendida: true, canales: { lurveta: true }, tratos: [{ usuario: 'otro', nombre: 'laura', carino: true }, { usuario: '*', usted: true, corto: true, dato: 'el reloj azul vale 90 mil' }, { usuario: '$mal', usted: true }] });
    nota(r.b.fino === true && r.b.tratos === 2, 'guarda el trato de cada quien y el de la gente nueva; lo mal formado no entra', JSON.stringify(r.b));
    await escribe('otro', 'jhonatan', 'hola'); dichos = await deNexa('otro');
    nota(/^Hola, Laura\./.test(dichos[dichos.length - 1]), 'a quien va con cariño, por su nombre', dichos[dichos.length - 1]);
    await escribe('ana', 'jhonatan', '¿cuánto vale el reloj azul?'); dichos = await deNexa('ana');
    nota(/me dejó dicho: el reloj azul vale 90 mil\.$/.test(dichos[dichos.length - 1]), 'a la gente nueva, el precio con las palabras de él', dichos[dichos.length - 1]);
    await llamar('POST /nexus/ausencia', 'jhonatan', { encendida: false });
    const textos = ['hola mijo', 'reloj azul', 'me caí', 'cuánto vale', 'Mamita'];
    nota(!registros.some(x => textos.some(t => String(x).includes(t))), 'lo que dicen ni lo que contesta Nexa va a los registros', registros.filter(x => textos.some(t => String(x).includes(t))).join(' | '));
    const enBase = await mongoose.connection.collection('nexa_ausencias').find({}).toArray();
    nota(enBase.length === 0, 'la base no guarda nada de Nexa después de apagar');

    await mongoose.disconnect(); await m.stop();
    console.log(`\n${bien} bien, ${mal} mal`);
    process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
