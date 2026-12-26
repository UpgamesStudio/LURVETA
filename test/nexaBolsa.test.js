/**
 * «Tu uso de Nexa» (modulos/nexus/bolsa.js, NEXA_BOLSA=1): cuánto gasta cada cosa, los dos topes, la asistencia que no se corta, la devolución
 * a su ventana y lo que conserva quien ya había pagado. Primero con la base y el reloj simulados; después, con un Mongo en memoria y las rutas.
 * Sin red y sin gastar IA. Autónomo: `node test/nexaBolsa.test.js`.
 */
'use strict';
for (const k of Object.keys(process.env)) if (/^(NEXA_|IA_)/.test(k)) delete process.env[k];
const B = require('../modulos/nexus/bolsa'), D = require('../modulos/derechos'), P = require('../modulos/nexus/planApp');
let bien = 0, mal = 0;
const nota = (ok, t, det) => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${t}${ok || det === undefined ? '' : `\n      ${JSON.stringify(det)}`}`); };
const DIA = 864e5, HORA = 36e5, LUNES = Date.UTC(2026, 11, 28, 5);   // lunes 28 dic 2026, 00:00 en Colombia
const TIPICO = { entrada: 3700, salida: 350 };

async function reglas(guarda, titulo) {
    const compras = { t5: 20, t6: 20 }; let t = LUNES + 60e3, empezo = t; const repo = { ...guarda, inicio: async () => empezo, diasDesde: async u => compras[u] || 0 }; B.usar({ repo, ahora: () => t });
    const dentro = d => new Date(t + d * DIA), gratis = {}, premium = { planHasta: dentro(20) }, avanzado = { planHasta: dentro(20), avanzadoHasta: dentro(20) };
    const uso = async u => { const e = await repo.lee(u); return e ? [e.v.p, e.s.p] : [0, 0]; };
    const mensaje = async (u, c, x = TIPICO) => { const r = await B.conversar(u, c); if (r) await B.liquidar(u, r.id, { uso: x }); return r; };
    /** Deja la cuenta con `v` puntos en la ventana y `s` en la semana. */
    const lleva = async (u, v, s) => { const e = await repo.lee(u); await repo.pon(u, e?.rev, { ...(e || { r: [] }), v: { k: Math.floor((t - 5 * HORA) / (3 * HORA)), p: v, a: 0, m: 0 }, s: { k: Math.floor((t - 4 * DIA - 5 * HORA) / (7 * DIA)), p: s, a: 0, m: 0 } }); };
    console.log(`\n${titulo}: cuánto gasta cada cosa`);
    let r = await mensaje('a', gratis); nota(r.via === 'bolsa' && !r.potente && (await uso('a')).join() === '100,100', 'un mensaje típico son 100 puntos en Gratis, en la ventana y en la semana', await uso('a'));
    r = await mensaje('b', premium); nota(r.potente && (await uso('b')).join() === '100,100', 'y 100 en Premium, con el modelo potente');
    await mensaje('c', gratis, { entrada: 1405, salida: 101 }); await mensaje('d', premium, { entrada: 17387, salida: 944 });
    nota((await uso('c'))[0] < 45 && (await uso('d'))[0] > 400, 'un saludo gasta menos de la mitad y un trabajo largo, más de cuatro', [await uso('c'), await uso('d')]);
    r = await B.conversar('e', premium, 'mirar'); await B.liquidar('e', r.id); nota((await uso('e'))[0] === 170, 'preguntar por lo que ve en realidad aumentada: 170');
    r = await B.ayudar('e2', premium, true); await B.liquidar('e2', r, { micro: 3500 }); nota((await uso('e2'))[0] === 85, 'la misma pregunta como asistencia: la mitad');
    r = await B.ayudar('e3', premium); await B.liquidar('e3', r, { micro: B.microUsd(B.LIGERO, { entrada: 2591, salida: 107 }) }); nota((await uso('e3'))[0] === 17, 'entender una orden: la mitad de lo que cuesta', await uso('e3'));
    let id = await B.crear('f', premium, 'modelo'); await B.liquidar('f', id, { uso: { entrada: 2000, salida: 500 } }); nota((await uso('f'))[0] === 150, 'un modelo barato: el mínimo, 150', await uso('f'));
    id = await B.crear('g', avanzado, 'pagina'); await B.liquidar('g', id, { uso: { entrada: 9000, salida: 2700 } }); nota((await uso('g'))[0] === 333, 'una página: lo que gastó', await uso('g'));
    id = await B.crear('g2', premium, 'pagina', true); await B.liquidar('g2', id, { uso: { entrada: 2000, salida: 500 } }); nota((await uso('g2'))[0] === 70, 'corregir una que ya existe: lo que gastó, sin mínimo', await uso('g2'));
    await B.gastar('h', avanzado, 17000); nota((await uso('h'))[0] === 1157, 'un encargo suma lo de cada paso', await uso('h'));

    console.log(`\n${titulo}: los topes`);
    const caben = async (u, c) => { let n = 0; while (n < 2000 && await mensaje(u, c)) n++; return n; };
    const [x, y, z] = await Promise.all([caben('t1', gratis), caben('t2', premium), caben('t3', avanzado)]); nota(x === 55 && y === 110 && z === 330, 'cada 3 horas: 55, 110 y 330 mensajes típicos', [x, y, z]);
    await lleva('t4', 0, 34900); await lleva('t5', 0, 69900); await lleva('t6', 0, 119900);
    nota(await mensaje('t4', gratis) && !await mensaje('t4', gratis) && await mensaje('t5', premium) && !await mensaje('t5', premium) && await mensaje('t6', avanzado) && !await mensaje('t6', avanzado), 'por semana: 350, 700 y 1.200, aunque quede ventana');
    let e = await B.estado('t1', gratis); nota(e.queda === 0 && e.limites[0].mensajes === 0 && e.limites[1].queda === 84 && +e.limites[0].reinicio === LUNES + 3 * HORA && +e.limites[1].reinicio === LUNES + 7 * DIA, 'dice cuánto queda y cuándo se renueva cada uno', e);
    const juntos = await Promise.all(Array.from({ length: 12 }, () => B.conversar('t7', gratis))); nota((await uso('t7'))[0] === 1200 && new Set(juntos.map(j => j.id)).size === 12, 'doce a la vez se cuentan todos', await uso('t7'));
    await lleva('t8', 5450, 5450); const dos = await Promise.all([B.conversar('t8', gratis), B.conversar('t8', gratis)]); nota(dos.filter(Boolean).length === 1, 'con lugar para uno solo, de dos a la vez entra uno');
    await lleva('t9', 10900, 10900); nota(!await B.crear('t9', premium, 'pagina') && !!await mensaje('t9', premium), 'si no alcanza para el mínimo de una página, no la empieza; conversar todavía cabe');

    console.log(`\n${titulo}: lo que no contestó no gasta`);
    r = await B.conversar('v1', gratis); await B.soltar('v1', r.id); nota((await uso('v1')).join() === '0,0', 'vuelve a la ventana y a la semana');
    await B.soltar('v1', r.id); await mensaje('v1', gratis); await B.soltar('v1', r.id); await B.liquidar('v1', r.id, { uso: TIPICO }); nota((await uso('v1')).join() === '100,100', 'una sola vez: repetirlo no regala ni cobra nada');
    r = await B.conversar('v2', gratis); await mensaje('v2', gratis); t += 3 * HORA; await mensaje('v2', gratis); await B.soltar('v2', r.id); nota((await uso('v2')).join() === '100,200', 'si la ventana ya se renovó, vuelve solo a la semana de donde salió', await uso('v2'));
    r = await B.conversar('v3', gratis); t += 7 * DIA; await mensaje('v3', gratis); await B.soltar('v3', r.id); nota((await uso('v3')).join() === '100,100', 'si también cambió la semana, la nueva no recibe nada', await uso('v3'));
    await B.conversar('v4', gratis); t += 16 * 60e3; await mensaje('v4', gratis); nota((await uso('v4')).join() === '100,100', 'si el servidor se cayó a la mitad, a los 15 minutos se devuelve sola', await uso('v4'));
    id = await B.crear('v5', premium, 'pagina'); t += 40 * 60e3; await mensaje('v5', premium); nota((await uso('v5'))[1] === 410, 'una página que tarda no se devuelve antes de tiempo', await uso('v5')); await B.soltar('v5', id); nota((await uso('v5'))[1] === 100, 'y si no salió, no se cobra');

    console.log(`\n${titulo}: la asistencia no se corta`);
    const ayudas = async (u, c, n, micro, imagen) => { let k = 0; for (; k < n; k++) { const i = await B.ayudar(u, c, imagen); if (!i) break; await B.liquidar(u, i, { micro }); } return k; };
    await ayudas('s1', gratis, 100, 3500, true); e = await repo.lee('s1'); nota(e.v.p === 2750 && e.v.a === 2750, 'ocupa como mucho media bolsa: queda la otra mitad para conversar', e.v);
    nota(await caben('s1', gratis) === 28, 'y esa mitad se puede usar', await uso('s1'));
    nota(await ayudas('s1', gratis, 5, 3500, true) === 5, 'con la bolsa llena sigue ayudando');
    let k = await ayudas('s1', gratis, 1000, 3500, true); e = await repo.lee('s1'); nota(k > 50 && k < 200 && e.d.u <= 600000 && e.d.u > 590000, 'hasta US$0,60 al día por fuera de la bolsa', { k, u: e.d.u });
    await lleva('s2', 5500, 35000); nota(await ayudas('s2', gratis, 150, 480) === 150 && (await uso('s2'))[1] === 35000, 'haber conversado mucho no le quita la ayuda');
    t += DIA; nota(await ayudas('s1', gratis, 1, 3500, true) === 1, 'al otro día vuelve');
    id = await B.ayudar('s3', premium, true); await B.soltar('s3', id); e = await repo.lee('s3'); nota(!e.v.p && !e.v.a && !e.d.u && !e.r.length, 'una ayuda que no salió no deja rastro', e);

    const fila = require('../rutas/creaciones').ESPERAS, t1 = t; id = await B.crear('cola', premium, 'pagina'); t += fila.reduce((x, y) => x + y, 0) + (fila.length + 1) * 10 * 60e3;
    r = await B.liquidar('cola', id, { uso: { entrada: 20000, salida: 6000 } }); e = await repo.lee('cola'); nota(r && r.puntos > 700 && e.s.p === r.puntos, 'una creación que esperó en la fila hasta el final paga lo que gastó de verdad', { r, s: e?.s }); t = t1;

    console.log(`\n${titulo}: mano y cámara`);
    nota((await B.mano('m1', gratis, { id: 'tramo-01', minutos: 5 })).quedan === 5 && (await B.mano('m1', gratis, { id: 'tramo-01', minutos: 5 })).quedan === 5, 'el mismo tramo no se cuenta dos veces');
    r = await B.mano('m1', gratis, { id: 'tramo-02', minutos: 5 }); nota(r.puede && r.quedan === 0 && !(await B.mano('m1', gratis, { id: 'tramo-03', minutos: 5 })).puede && (await uso('m1')).join() === '0,0', 'Gratis: 10 minutos al día y sin tocar lo de conversar', r);
    nota((await B.mano('m1', gratis, { id: 'tramo-04', minutos: 5, asistencia: true })).puede, 'como asistencia no se cuenta ni se corta');
    await B.mano('m2', premium, { id: 'tramo-01', minutos: 10 }); nota((await uso('m2'))[0] === 50, 'en los planes: 50 cada 10 minutos'); await lleva('m2', 11000, 11000); nota(!(await B.mano('m2', premium, { id: 'tramo-02', minutos: 10 })).puede, 'y se pausa con la bolsa vacía');

    console.log(`\n${titulo}: quien ya había pagado conserva lo que más le convenga`);
    const pesado = { entrada: 17387, salida: 944 };   // 437 puntos: con la bolsa caben 26; antes, 50
    B.usar({ repo, ahora: () => t }); empezo = t; let n = 0; while (n < 200 && await mensaje('p1', premium, pesado)) n++; nota(n === 50, 'con mensajes pesados, sus 50 de antes', n);
    n = 0; while (n < 200 && await mensaje('p2', premium)) n++; nota(n === 110, 'con mensajes típicos, los 110 de la bolsa', n);
    compras.p3 = 30; n = 0; while (n < 200 && await mensaje('p3', { planHasta: dentro(30) }, pesado)) n++; nota(n === 26, 'quien compró después, solo la bolsa', n);
    compras.p4 = 30; nota(+(await B.estado('p4', { planHasta: new Date(t + 35 * DIA) })).conserva.hasta === t + 5 * DIA, 'quien renovó lo conserva solo hasta donde ya había pagado');
    nota(!(await B.estado('p5', { planHasta: new Date(t - DIA) })).conserva && !(await B.estado('p6', {})).conserva, 'vencido o Gratis: nada que conservar');
    n = 0; while (n < 200 && await mensaje('p7', gratis, pesado)) n++; nota(n < 20, 'Gratis va por la bolsa');
}

(async () => {
    console.log('\nApagada por defecto');
    nota(!B.activa({}) && !B.activa({ NEXA_BOLSA: '0' }) && B.activa({ NEXA_BOLSA: '1' }), 'solo con NEXA_BOLSA=1');
    nota(D.nexaPremiumTexto() === '50 mensajes de Nexa cada 3 horas (hasta 700 por semana)' && P.puede({ planHasta: new Date(Date.now() + DIA) }, 'paginas').status === 404, 'apagada, los textos y los planes son los de hoy');
    process.env.NEXA_BOLSA = '1';
    nota(D.nexaPremiumTexto() === 'el doble de uso de Nexa cada 3 horas, con límite semanal' && D.nexaPremiumPublico().textos.avanzado === '6 veces el uso de Gratis cada 3 horas, con límite semanal' && D.nexaPremiumPublico().veces.avanzado.semana === 3.4, 'encendida, dicen lo nuevo', D.nexaPremiumPublico());
    const a = B.ajustes({ NEXA_BOLSA_GRATIS_3H: '60', NEXA_BOLSA_AVANZADO_SEMANA: '1050', NEXA_BOLSA_ASISTENCIA_USD: '0.4', NEXA_BOLSA_MANO: '0', NEXA_BOLSA_CREAR_MIN: 'x', NEXA_BOLSA_PREMIUM_3H: '-5' });
    nota(a.planes.gratis.ventana === 6000 && a.planes.avanzado.semana === 105000 && a.asistenciaDia === 400000 && a.mano === 0 && a.crear === 150 && a.planes.premium.ventana === 11000, 'cada número se ajusta; uno mal escrito deja el de siempre', a);
    await reglas(B.repoMemoria(), 'Simulada');

    // ── Con un Mongo de verdad (en memoria): las mismas reglas y las rutas ──
    const mongoose = require('mongoose'), { MongoMemoryServer } = require('mongodb-memory-server'), llm = require('../modulos/nexus/llm'), cerebro = require('../modulos/nexus/cerebro');
    const m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri('nexabolsa'));
    await reglas(B.repoMongo(mongoose), 'Mongo');
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, planHasta: Date, iaCreditos: Number, iaUso: Object, iaReservas: { type: Array, select: false } }, { strict: false })), LiveTx = mongoose.model('LiveTx', new mongoose.Schema({ usuario: String, destinatario: String, fecha: Date }, { strict: false }));
    const ya = Date.now(), gris = {}, prem = { planHasta: new Date(ya + 9 * 864e5) }, conGasto = p => B.usar({ repo: { lee: async () => ({ s: { k: Math.floor((ya - (4 * 864e5 + 5 * 3600e3)) / (7 * 864e5)), p, a: 0, m: 0 } }) }, ahora: () => ya });
    conGasto(35000); let sube = await B.alSubir('x', gris); nota(sube.premium === 'Lo que ya usaste de Nexa esta semana también cuenta en Premium: te quedará el 50 % de la semana, y el lunes vuelve a estar completo.' && /en Avanzado: te quedará el 70 % de la semana/.test(sube.avanzado), 'antes de subir de plan se dice cuánto queda esta semana', sube);
    sube = await B.alSubir('x', prem); nota(!sube.premium && /Avanzado/.test(sube.avanzado), 'a quien ya tiene Premium, solo lo de Avanzado', sube);
    conGasto(50); nota(await B.alSubir('x', gris) === null, 'si casi no ha usado, no se dice nada'); conGasto(35000); process.env.NEXA_BOLSA = '0'; nota(await B.alSubir('x', gris) === null, 'apagada, tampoco'); process.env.NEXA_BOLSA = '1';
    B.usar(); const base = B.repoMongo(mongoose), hoy = Date.now();
    await mongoose.connection.collection('nexa_bolsa').deleteMany({}); nota(await base.inicio(hoy) === hoy && await base.inicio(hoy + 5) === hoy, 'el día en que empezó queda fijo');
    await LiveTx.create([{ tipo: 'plan', usuario: 'q', fecha: new Date(hoy - 5 * DIA), planId: 'pase30', planDias: 30 }, { tipo: 'plan', usuario: 'q', fecha: new Date(hoy + 1000), planId: 'pase30', planDias: 30 }, { tipo: 'plan', usuario: 'otro', destinatario: 'q', fecha: new Date(hoy + 1000), planId: 'pase7' },
        { tipo: 'plan', usuario: 'q', fecha: new Date(hoy + 1000), planId: 'pase365', planDias: 365, estado: 'revertida' }, { tipo: 'plan', usuario: 'q', destinatario: 'otro', fecha: new Date(hoy + 1000), planId: 'pase365', planDias: 365 }]);
    nota(await base.diasDesde('q', hoy) === 37, 'cuenta lo comprado y regalado después; lo de antes, lo reembolsado y lo que regaló, no', await base.diasDesde('q', hoy));

    console.log('\nLas rutas');
    process.env.NEXA_PUBLICA = '1';
    const rutas = {}, app = { get(r, ...f) { rutas['GET ' + r] = f; }, post(r, ...f) { rutas['POST ' + r] = f; }, delete() {}, put() {} }, errores = [], logger = { info() {}, warn: x => errores.push(x), error: x => errores.push(x) };
    const deps = { verificarToken: (q, s, n) => n(), usuarioOpcional: q => q.usuario, Juego: null, Usuario, logger };
    const Q = require('../rutas/nexus').registrar(app, deps); require('../rutas/nexusManos').registrar(app, deps);
    const pide = async (usuario, met, ruta, body = {}) => { const res = { c: 200, b: null, locals: {}, status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; } }, f = rutas[`${met} ${ruta}`], req = { usuario, body, headers: { 'x-nexa-canal': 'publica' }, query: {} }; let i = 0; const sigue = async () => { const g = f[++i]; if (g) await g(req, res, sigue); }; await f[0](req, res, sigue); return res; };
    await Usuario.create([{ usuario: 'gina', iaCreditos: 0 }, { usuario: 'pre', planHasta: new Date(hoy + 9 * DIA), iaCreditos: 0 }, { usuario: 'cred', iaCreditos: 1 }]);
    const puntos = async u => (await base.lee(u))?.s.p || 0, lleno = async (u, p) => { const d = await base.lee(u); await base.pon(u, d.rev, { ...d, v: { ...d.v, p } }); };
    let limitada = false, potente = null; cerebro.responder = async o => { potente = o.premium; return { texto: 'Hola.', items: [], acciones: [], fuente: 'ia', limitada, uso: limitada ? { entrada: 0, salida: 0 } : TIPICO }; };
    let dice = null; llm.disponible = () => true; llm.completar = async () => (dice === null ? null : { modelo: 'openai/gpt-oss-20b', uso: { entrada: 2574, salida: 96 }, mensaje: { content: typeof dice === 'string' ? dice : JSON.stringify(dice) } });
    let r = await pide('gina', 'POST', '/nexus/chat', { mensaje: 'hola' }); nota(r.c === 200 && await puntos('gina') === 100 && potente === false && r.b.cuota.uso.queda === 98 && r.b.cuota.restantesHoy === 54, 'chat: gasta un mensaje típico y la respuesta trae lo que queda', r.b);
    await pide('pre', 'POST', '/nexus/chat', { mensaje: 'hola' }); nota(potente === true, 'Premium responde con el modelo potente');
    limitada = true; r = await pide('gina', 'POST', '/nexus/chat', { mensaje: 'hola' }); nota(r.c === 200 && r.b.limitada && await puntos('gina') === 100, 'si la IA no contestó y salió el respaldo, no gasta', await puntos('gina')); limitada = false;
    await lleno('gina', 5500); r = await pide('gina', 'POST', '/nexus/chat', { mensaje: 'hola' }); nota(r.c === 402 && r.b.code === 'IA_LIMITE' && r.b.puedeLurs && /Se acabó tu uso de Nexa de estas 3 horas\. Se renueva el .*sigue funcionando.*Lurs.*Premium: el doble de uso de Nexa/.test(r.b.error), 'sin bolsa: lo dice, con cuándo se renueva', r.b);
    dice = { pasos: [{ tipo: 'brillo', direccion: 'bajar' }] }; r = await pide('gina', 'POST', '/nexus/plan', { frase: 'bájale el brillo', acciones: ['brillo'], version: 3 }); nota(r.c === 200 && r.b.pasos[0]?.tipo === 'brillo', 'y aun así sigue ayudándole con el teléfono', r.b);
    await pide('cred', 'POST', '/nexus/chat', { mensaje: 'hola' }); await lleno('cred', 5500); r = await pide('cred', 'POST', '/nexus/chat', { mensaje: 'hola' }); nota(r.c === 200 && (await Usuario.findOne({ usuario: 'cred' }).lean()).iaCreditos === 0, 'los créditos comprados antes se siguen usando después');
    const an = await puntos('pre'); r = await pide('pre', 'POST', '/nexus/plan', { frase: 'bájale el brillo', acciones: ['brillo'], version: 3 }); nota(await puntos('pre') === an + 17, 'una orden: la mitad', await puntos('pre') - an);
    dice = { charla: true }; await pide('pre', 'POST', '/nexus/plan', { frase: 'cuéntame un chiste', acciones: ['brillo'], version: 3 }); nota(await puntos('pre') === an + 17, 'si era para conversar, entenderla no se cobra aparte');
    dice = null; r = await pide('pre', 'POST', '/nexus/asistir', { modo: 'describir', texto: 'hola' }); nota(r.c === 503 && await puntos('pre') === an + 17, 'si la IA no pudo leer, no gasta', r.b);
    dice = 'Es un chat.'; r = await pide('pre', 'POST', '/nexus/asistir', { modo: 'describir', texto: 'hola' }); nota(r.c === 200 && await puntos('pre') === an + 34, 'leer la pantalla: la mitad', await puntos('pre') - an);
    const JPG = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.alloc(2000, 7)]).toString('base64');
    r = await pide('pre', 'POST', '/nexus/pantalla', { imagen: JPG }); nota(r.c === 200 && await puntos('pre') === an + 119, 'mirar una imagen como asistencia: 85', await puntos('pre') - an);
    r = await pide('pre', 'POST', '/nexus/pantalla', { imagen: JPG, origen: 'camara', modo: 'preguntar', pregunta: '¿qué es?', para: 'realidad' }); nota(r.c === 200 && await puntos('pre') === an + 289, 'en realidad aumentada: 170', await puntos('pre') - an);
    dice = null; r = await pide('pre', 'POST', '/nexus/pantalla', { imagen: JPG, para: 'realidad' }); nota(r.c === 503 && await puntos('pre') === an + 289, 'y si no pudo ver, nada');
    r = await pide('pre', 'POST', '/nexus/uso/mano', { id: 'tramo-uno', minutos: 10 }); nota(r.c === 200 && r.b.puede && await puntos('pre') === an + 339 && (await pide('pre', 'POST', '/nexus/uso/mano', { id: 'x', minutos: 99 })).c === 400, 'mano y cámara: la app avisa los minutos', r.b);
    r = await pide('pre', 'GET', '/nexus/cuota'); nota(r.b.uso.nombre === 'Tu uso de Nexa' && r.b.uso.conserva && r.b.premiumLimites[0].max === 110 && r.b.premiumQuedan > 0, 'la cuota trae el porcentaje, los campos de siempre y lo que conserva', r.b);
    nota(!(await base.lee('pre')).r.length && !/hola|brillo|chiste/.test(JSON.stringify(await mongoose.connection.collection('nexa_bolsa').find({}).toArray())), 'no queda nada apartado ni una palabra de lo que se dijo');
    nota(!errores.length, 'sin errores en el registro', errores);

    console.log('\nPáginas, modelos y documentos');
    process.env.NEXA_CREACIONES = '1';
    const G = require('../modulos/creaciones/guardado'), H = require('../modulos/creaciones/hacer'), puedeDeVerdad = P.puede;
    let sale = { ok: true, json: { a: 1 }, titulo: 'x', leer: 'uno', uso: { entrada: 9000, salida: 2700, vueltas: 1 } }, noVeto = () => null;
    const repoC = G.repoMemoria(), cuentas = { pau: { planHasta: new Date(hoy + 9 * DIA) }, gus: {} };
    // Con su puerta abierta a mano: siguen sin ofrecerse (`existe: false`) hasta que estén probadas
    const abiertas = P.FUNCIONES.filter(f => ['paginas', 'modelos_3d', 'documentos'].includes(f.id)); nota(abiertas.length === 3 && abiertas.every(f => !f.existe) && puedeDeVerdad(cuentas.pau, 'paginas').status === 404, 'siguen apagados');
    const permisosDeVerdad = P.permisos; P.permisos = () => ({ con: () => (q, s, n) => { q.nexa = { canal: 'publica', sinLimites: q.usuario === 'jefe' }; return n(); } });
    require('../rutas/creaciones').registrar(app, { verificarToken: (q, s, n) => n(), Usuario, logger, mongoose, repo: repoC, cuenta: async u => cuentas[u] || {}, esDueno: async u => u === 'jefe', hacer: { ...H, noVa: noVeto, hacer: async () => { await new Promise(k => setTimeout(k, 20)); return sale; }, cambios: () => ({ quitadas: [1], puestas: [1], decir: 'Listo' }) } }); P.permisos = permisosDeVerdad;
    let nc = 0; const pideC = async (u, met, ruta, body, id) => { const res = { c: 200, status(c) { this.c = c; return this; }, json(b) { this.b = b; this.headersSent = true; return this; } }, req = { usuario: u, body, params: { id }, headers: {} }, f = rutas[`${met} ${ruta}`]; let i = 0; const sigue = async () => { const g = f[++i]; if (g) await g(req, res, sigue); }; await f[0](req, res, sigue); await new Promise(k => setTimeout(k, 60)); return res; };
    const crea = (u, clase = 'pagina') => pideC(u, 'POST', '/creaciones', { clase, pedido: 'los planetas', id: `pedido-${++nc}-abc` });
    r = await crea('pau'); const cId = r.b.creacion.id; nota(r.c === 200 && await puntos('pau') === 333, 'al terminar cobra lo que gastó', await puntos('pau'));
    sale = { ...sale, uso: { entrada: 1500, salida: 300, vueltas: 1 } }; await crea('pau', 'modelo'); nota(await puntos('pau') === 483, 'o el mínimo, 150', await puntos('pau'));
    r = await pideC('pau', 'POST', '/creaciones/:id/cambiar', { cambio: 'más azul' }, cId); nota(r.c === 200 && await puntos('pau') === 532, 'un cambio: lo que gastó', [r.b, await puntos('pau')]);
    sale = { ok: false, motivo: 'NO_SALIO', uso: { entrada: 9000, salida: 900 } }; await crea('pau'); await pideC('pau', 'POST', '/creaciones/:id/cambiar', { cambio: 'más rojo' }, cId); nota(await puntos('pau') === 532 && !(await base.lee('pau')).r.length, 'lo que no salió no se cobra', await puntos('pau'));
    await lleno('pau', 10900); r = await crea('pau'); nota(r.c === 402 && r.b.code === 'IA_LIMITE' && r.b.uso.queda === 1 && !('mensajes' in r.b.uso.limites[0]) && (await repoC.lista('pau')).length === 3, 'si no alcanza, lo dice y no deja nada a medias', r.b);
    await crea('jefe'); nota(await puntos('jefe') === 0, 'el dueño, en su versión de prueba, no gasta');
    nota(P.publico(cuentas.pau).plan === 'premium' && !P.publico(cuentas.pau).funciones.some(f => f.id === 'paginas'), 'y la app todavía no los muestra');

    console.log('\nEl editor de Blogs');
    const Limites = require('../modulos/limites'), Escritor = require('../modulos/blogs/escritor');
    require('../rutas/blogs').registrar(app, { verificarToken: (q, s, n) => n(), verificarAdmin: (q, s, n) => n(), Usuario, Limites, logger, mongoose, JWT_SECRET: 'x', APP_URL: '', API_URL_SELF: '' });
    await Usuario.create([{ usuario: 'bea', planHasta: new Date(hoy + 9 * DIA) }, { usuario: 'blas' }]);
    const ayuda = u => pide(u, 'POST', '/blogs/nexus/ayuda', { accion: 'texto', modo: Object.keys(Escritor.ACCIONES_TEXTO)[0], texto: 'Este es un texto para mejorar.' }).then(async x => { await new Promise(k => setTimeout(k, 40)); return x; }), propio = () => Limites.leer('blog-nexus-texto:blas', Limites.DIA);
    llm.json = async () => null; r = await ayuda('bea'); nota(r.c === 502 && await puntos('bea') === 0 && !(await base.lee('bea')).r.length, 'Premium: si la IA falla, vuelve a la bolsa', [r.b, await puntos('bea')]);
    r = await ayuda('blas'); nota(r.c === 502 && await propio() === 0, 'Gratis: vuelve a su cupo del editor', [r.b, await propio()]);
    llm.json = async () => ({ texto: 'Este texto quedó mejor.' }); r = await ayuda('bea'); nota(r.c === 200 && await puntos('bea') === 100 && r.b.cupo.uso.queda === 99 && !('quedan' in r.b.cupo), 'si sale, gasta uno y dice el porcentaje que queda', r.b);
    r = await ayuda('blas'); nota(r.c === 200 && await propio() === 1 && !(await base.lee('blas')), 'y en Gratis, uno de su cupo del editor, sin tocar la bolsa');
    process.env.NEXA_BOLSA = '0'; llm.json = async () => null; await ayuda('bea'); nota(await puntos('bea') === 100, 'apagada, el editor no toca la bolsa'); process.env.NEXA_BOLSA = '1';
    await mongoose.disconnect(); await m.stop();
    console.log(`\n«Tu uso de Nexa»: ${bien} pruebas bien${mal ? `, ${mal} mal` : ''}`); process.exit(mal ? 1 : 0);
})().catch(e => { console.error('  ✗', e); process.exit(1); });
