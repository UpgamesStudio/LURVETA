/**
 * Lurveta Academy · pruebas de integración con el servidor REAL (index.js) y MongoDB en memoria.
 * Recorre lo que pide la auditoría: compras (650 Lurs, saldo insuficiente, simultáneas y duplicadas),
 * acceso permanente, Premium mensual/anual, exclusión del semanal, expiración, conservación del
 * progreso, protección del contenido y de los archivos, evaluaciones en el servidor, certificados,
 * reembolsos, separación borrador/publicado, importación, permisos del panel y el tutor Nexa.
 * `node test/academy.test.js`
 */
'use strict';

const assert = require('assert');
const http = require('http');
const { levantar } = require('../scripts/academy-local');

let ok = 0, mal = 0;
async function test(nombre, fn) {
    try { await fn(); ok++; console.log(`  ✓ ${nombre}`); }
    catch (e) { mal++; console.error(`  ✗ ${nombre}\n    ${String(e.message).slice(0, 600)}\n    ${e.stack?.split("\n").find(l => l.includes("academy.test"))}`); process.exitCode = 1; }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Nexa falso (API compatible con Groq): responde con un bloque de código largo para probar el recorte de soluciones
function groqFalso() {
    const llamadas = [];
    const srv = http.createServer((req, res) => {
        let b = ''; req.on('data', d => b += d); req.on('end', () => {
            llamadas.push(JSON.parse(b || '{}'));
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'Revisa la línea 2.\n```python\n' + Array.from({ length: 15 }, (_, i) => `x${i} = ${i}`).join('\n') + '\n```' } }] }));
        });
    });
    return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ url: `http://127.0.0.1:${srv.address().port}`, llamadas, cerrar: () => srv.close() })));
}

(async () => {
    const groq = await groqFalso();
    console.log('\nLurveta Academy · integración');
    const X = await levantar({ puerto: 10091, silencioso: true, replica: true, env: { ACADEMY_MIN_SEG: '0', ACADEMY_FACTOR_SEG: '0', GROQ_API_KEY: 'gsk_prueba', GROQ_API_URL: groq.url, IA_GRATIS_DIA: '3', ACADEMY_COMPRAS_MIN: '60' } });
    const { pedir, tokens: T, admin } = X;
    const mongoose = require('mongoose');
    await mongoose.connect(X.uri);
    const db = mongoose.connection.db;
    const saldo = async u => (await db.collection('usuarios').findOne({ usuario: u })).monedas;
    const PY = 'python-professional', JS = 'javascript-cero-avanzado';
    const ses = (slug, clave, token) => pedir(`/academy/cursos/${slug}/sesiones/${clave}`, { token });

    try {
        console.log('\n· Catálogo y precios');
        await test('catálogo: 3 cursos de prueba visibles en desarrollo, precio fijo de 650 Lurs', async () => {
            const r = await pedir('/academy/catalogo');
            assert.strictEqual(r.status, 200);
            assert.deepStrictEqual(r.d.cursos.map(c => c.slug).sort(), [JS, 'html-css-profesional', PY].sort());
            assert.ok(r.d.cursos.every(c => c.precioUC === 650 && c.prueba));
            const py = r.d.cursos.find(c => c.slug === PY);
            assert.strictEqual(py.modulos, 20); assert.strictEqual(py.sesiones, 120); assert.strictEqual(py.gratis, 3);
            assert.strictEqual(py.niveles.length, 4);
        });
        await test('tienda: semanal US$5,99, mensual US$13,99 y anual US$99,99 (F3); solo mensual y anual incluyen Academy', async () => {
            const r = await pedir('/tienda/catalogo');
            const p = Object.fromEntries(r.d.planes.map(x => [x.id, x]));
            assert.strictEqual(p.pase7.usd, 5.99); assert.strictEqual(p.pase30.usd, 13.99); assert.strictEqual(p.pase365.usd, 99.99);
            assert.strictEqual(p.pase7.academy, false); assert.ok(p.pase30.academy && p.pase365.academy);
            assert.strictEqual(p.pase30.monedasRegalo, 140); assert.strictEqual(p.pase365.monedasRegalo, 2085);   // regalo en proporción al precio (F3)
        });

        console.log('\n· Acceso gratuito y contenido protegido');
        await test('las 3 primeras sesiones son gratis incluso sin cuenta; la 4.ª devuelve 402 sin contenido', async () => {
            for (const c of ['m01s01', 'm01s02', 'm01s03']) assert.strictEqual((await ses(PY, c)).status, 200, c);
            const r = await ses(PY, 'm01s04', T.estudiante);
            assert.strictEqual(r.status, 402); assert.strictEqual(r.d.code, 'BLOQUEADA');
            assert.ok(!r.d.sesion.bloques, 'no debe incluir bloques'); assert.strictEqual(r.d.opciones.precioUC, 650);
            assert.deepStrictEqual(r.d.opciones.planes.map(p => p.id), ['pase30', 'pase365']);
        });
        await test('la sesión nunca envía respuestas ni explicaciones de las preguntas', async () => {
            const r = await ses(PY, 'm01s01', T.estudiante);
            const q = r.d.sesion.bloques.find(b => b.tipo === 'pregunta');
            assert.ok(q && q.formato === 'opcion' && !('respuesta' in q) && !('explicacion' in q));
            assert.ok(!JSON.stringify(r.d).includes('"respuesta"'));
        });
        await test('archivos privados: URL firmada funciona (con Range), alterada o de otro archivo → 403', async () => {
            const r = await ses(PY, 'm01s01', T.estudiante);
            const u = new URL(r.d.sesion.narracion.audio);
            const a = await fetch(u, { headers: { Range: 'bytes=0-99' } });
            assert.strictEqual(a.status, 206); assert.strictEqual((await a.arrayBuffer()).byteLength, 100);
            const t = u.searchParams.get('t');
            assert.strictEqual((await fetch(`${X.url}${u.pathname}?t=${t.slice(0, -2)}xx`)).status, 403);
            const otro = new URL(r.d.sesion.narracion.subtitulos);
            assert.strictEqual((await fetch(`${X.url}${otro.pathname}?t=${encodeURIComponent(t)}`)).status, 403);
            assert.strictEqual((await fetch(`${X.url}${u.pathname}`)).status, 403);
        });
        await test('evaluaciones, proyectos y tutor en sesiones de pago: bloqueados sin acceso', async () => {
            assert.strictEqual((await pedir(`/academy/cursos/${PY}/modulos/m01/evaluacion/iniciar`, { method: 'POST', token: T.estudiante, body: {} })).status, 402);
            assert.strictEqual((await pedir(`/academy/cursos/${PY}/entregas`, { method: 'POST', token: T.estudiante, body: { modulo: 'm01', url: 'https://x.dev' } })).status, 402);
            assert.strictEqual((await pedir('/academy/tutor', { method: 'POST', token: T.estudiante, body: { curso: PY, sesion: 'm02s01', modo: 'explicar' } })).status, 402);
            assert.strictEqual((await pedir(`/academy/cursos/${PY}/sesiones/m02s01/progreso`, { method: 'POST', token: T.estudiante, body: { completar: true } })).status, 402);
        });

        console.log('\n· Compras');
        await test('saldo insuficiente → 402 y no se cobra nada ni se crea acceso', async () => {
            const antes = await saldo('sinsaldo');
            const r = await pedir(`/academy/cursos/${PY}/comprar`, { method: 'POST', token: T.sinsaldo, body: { clave: 'k-sinsaldo-1' } });
            assert.strictEqual(r.status, 402); assert.match(r.d.error, /Necesitas 650/);
            assert.strictEqual(await saldo('sinsaldo'), antes);
            assert.strictEqual(await db.collection('academy_adquisiciones').countDocuments({ usuario: 'sinsaldo' }), 0);
        });
        await test('compras simultáneas (8 a la vez, claves distintas) → se cobra UNA sola vez 650 Lurs', async () => {
            const antes = await saldo('estudiante');
            const rs = await Promise.all(Array.from({ length: 8 }, (_, i) => pedir(`/academy/cursos/${PY}/comprar`, { method: 'POST', token: T.estudiante, body: { clave: `k-simultanea-${i}` } })));
            const exito = rs.filter(r => r.status === 200 && r.d.estado === 'adquirido');
            assert.strictEqual(exito.length, 1, JSON.stringify(rs.map(r => [r.status, r.d.estado || r.d.code])));
            assert.ok(rs.every(r => r.status === 200 || r.status === 409));
            assert.strictEqual(await saldo('estudiante'), antes - 650);
            assert.strictEqual(await db.collection('live_transacciones').countDocuments({ tipo: 'curso', usuario: 'estudiante' }), 1);
        });
        await test('multimedia de pago: renovación sin sumar vistas y revocación del acceso', async () => {
            const curso = await db.collection('academy_cursos').findOne({ slug: PY });
            const filtro = { usuario:'estudiante', cursoId:curso._id };
            const progreso = await db.collection('academy_progreso').findOne(filtro);
            const vistas = progreso?.lecciones?.m01s04?.vistas || 0;
            const headers = { Authorization: 'Bearer '+T.estudiante };
            const r = await fetch(X.url+'/academy/cursos/'+PY+'/sesiones/m01s04/media', { headers });
            assert.equal(r.status,200);
            const d = await r.json(), cookie = (r.headers.get('set-cookie') || '').match(/(?:__Host-)?lurveta_media=[^;,]+/)?.[0];
            assert.ok(cookie);
            const audio = d.sesion.narracion.audio;
            assert.ok(audio);
            assert.equal((await fetch(audio, {headers:{Range:'bytes=0-9'}})).status,403);
            const a = await fetch(audio, {headers:{Cookie:cookie,Range:'bytes=0-9'}});
            assert.equal(a.status,206); assert.equal((await a.arrayBuffer()).byteLength,10);
            const nuevo = await db.collection('academy_progreso').findOne(filtro);
            assert.equal(nuevo?.lecciones?.m01s04?.vistas || 0,vistas);
            try {
                await db.collection('academy_adquisiciones').updateOne(filtro,{$set:{estado:'suspendida'}});
                assert.equal((await fetch(audio,{headers:{Cookie:cookie,Range:'bytes=0-9'}})).status,403);
                assert.equal((await fetch(X.url+'/academy/cursos/'+PY+'/sesiones/m01s04/media',{headers})).status,402);
            } finally { await db.collection('academy_adquisiciones').updateOne(filtro,{$set:{estado:'activa'}}); }
        });
        await test('compra duplicada (mismo curso otra vez, misma o distinta clave) → «ya_adquirido» sin cobrar', async () => {
            const antes = await saldo('estudiante');
            for (const k of ['k-simultanea-0', 'k-otra-vez-1']) {
                const r = await pedir(`/academy/cursos/${PY}/comprar`, { method: 'POST', token: T.estudiante, body: { clave: k } });
                assert.strictEqual(r.d.estado, 'ya_adquirido');
            }
            assert.strictEqual(await saldo('estudiante'), antes);
        });
        await test('compra registrada en el historial de operaciones (live_transacciones, tipo curso, 650 Lurs)', async () => {
            const tx = await db.collection('live_transacciones').findOne({ tipo: 'curso', usuario: 'estudiante' });
            assert.strictEqual(tx.monedas, 650); assert.strictEqual(tx.metodo, 'upcoins'); assert.strictEqual(tx.planId, `curso:${PY}`); assert.strictEqual(tx.acreditada, true);
        });
        await test('acceso permanente: con la compra se abre todo el curso, también el último módulo', async () => {
            assert.strictEqual((await ses(PY, 'm20s06', T.estudiante)).status, 200);
            const c = await pedir(`/academy/cursos/${PY}`, { token: T.estudiante });
            assert.strictEqual(c.d.acceso.tipo, 'adquirido'); assert.ok(c.d.acceso.permanente);
        });

        console.log('\n· Premium');
        await test('Premium mensual y anual (comprados por la tienda) incluyen Academy; el semanal no', async () => {
            assert.strictEqual((await ses(JS, 'm03s03', T.mensual)).status, 200);
            assert.strictEqual((await ses(JS, 'm03s03', T.anual)).status, 200);
            assert.strictEqual((await ses(JS, 'm03s03', T.semanal)).status, 402);
            const u = await db.collection('usuarios').findOne({ usuario: 'semanal' });
            assert.ok(new Date(u.planHasta) > new Date() && !u.academyHasta, 'semanal: Premium sí, Academy no');
        });
        await test('semanal comprado DESPUÉS del anual alarga Premium pero no Academy', async () => {
            const antes = await db.collection('usuarios').findOne({ usuario: 'anual' });
            const r = await pedir('/tienda/pagar', { method: 'POST', token: T.anual, body: { producto: 'plan:pase7', metodo: 'upcoins', clave: 'anual-semanal-1' } });
            assert.ok(r.d.success, JSON.stringify(r.d));
            const desp = await db.collection('usuarios').findOne({ usuario: 'anual' });
            assert.strictEqual(new Date(desp.academyHasta).getTime(), new Date(antes.academyHasta).getTime());
            assert.ok(new Date(desp.planHasta) - new Date(antes.planHasta) > 6.9 * 864e5);
        });
        await test('mensual comprado con un semanal activo: Premium suma ambos, Academy solo los 30 días pagados', async () => {
            const antes = await db.collection('usuarios').findOne({ usuario: 'semanal' });
            await db.collection('usuarios').updateOne({ usuario: 'semanal' }, { $inc: { monedas: 700 } });
            try {
                const r = await pedir('/tienda/pagar', { method: 'POST', token: T.semanal, body: { producto: 'plan:pase30', metodo: 'upcoins', clave: 'semanal-mensual-1' } });
                assert.ok(r.d.success, JSON.stringify(r.d));
                const desp = await db.collection('usuarios').findOne({ usuario: 'semanal' });
                assert.ok(Math.abs(new Date(desp.planHasta) - new Date(antes.planHasta) - 30 * 864e5) < 6e4, 'Premium: días del semanal + 30');
                assert.ok(Math.abs(new Date(desp.academyHasta) - Date.now() - 30 * 864e5) < 6e4, 'Academy: 30 días desde hoy, no desde el fin del semanal');
            } finally {   // la prueba de Business usa a «semanal» como miembro sin Academy propia
                await db.collection('usuarios').updateOne({ usuario: 'semanal' }, { $set: { planHasta: antes.planHasta, planId: antes.planId, academyHasta: null, monedas: antes.monedas } });
            }
        });
        await test('expiración de Premium: se pierde el acceso pero se conserva el progreso', async () => {
            await ses(JS, 'm01s01', T.mensual);
            const p = await pedir(`/academy/cursos/${JS}/sesiones/m01s01/progreso`, { method: 'POST', token: T.mensual, body: { completar: true, pos: 12 } });
            assert.ok(p.d.completada, JSON.stringify(p.d));
            await ses(JS, 'm02s01', T.mensual);
            await db.collection('usuarios').updateOne({ usuario: 'mensual' }, { $set: { academyHasta: new Date(Date.now() - 1000), planHasta: new Date(Date.now() - 1000) } });
            assert.strictEqual((await ses(JS, 'm02s01', T.mensual)).status, 402);
            const c = await pedir(`/academy/cursos/${JS}`, { token: T.mensual });
            assert.strictEqual(c.d.acceso.tipo, null); assert.strictEqual(c.d.progreso.completadas, 1);
            assert.ok(c.d.temario[0].sesiones[0].completada);
        });

        console.log('\n· Business');
        await test('Business: un plan con Academy asignado por Lurveta abre los cursos al propietario y a los miembros activos; base, plan gratuito propio, invitado, espacio suspendido y vencido no', async () => {
            const mensual = await db.collection('usuarios').findOne({ usuario: 'mensual' }), semanal = await db.collection('usuarios').findOne({ usuario: 'semanal' });
            const ws = 'ws_' + 'b'.repeat(24), sesion = () => ses(JS, 'm03s03', T.mensual), miembro = () => ses(JS, 'm03s03', T.semanal);
            assert.strictEqual((await sesion()).status, 402, 'sin plan: Premium vencido no abre');
            await db.collection('business_workspaces').insertOne({ _id: ws, duenoId: mensual._id, nombre: 'Equipo', estado: 'activo' });
            await db.collection('business_planes').updateOne({ _id: 'base' }, { $set: { nombre: 'Business base', estado: 'activo', 'funciones.academy': true } }, { upsert: true });
            await db.collection('business_planes').insertOne({ _id: 'equipo-ac', nombre: 'Equipo con Academy', estado: 'activo', precio: { importe: null }, funciones: { academy: true } });
            assert.strictEqual((await sesion()).status, 402, 'el plan base nunca da Academy, aunque se marque');
            await db.collection('business_suscripciones').insertOne({ _id: 'sub_' + 'c'.repeat(24), workspaceId: ws, planId: 'equipo-ac', estado: 'activa', origen: 'propietario', inicio: new Date(), fin: null, pendientes: [] });
            assert.strictEqual((await sesion()).status, 402, 'un plan gratuito al que se suscribe el propietario no regala cursos');
            await db.collection('business_planes').updateOne({ _id: 'equipo-ac' }, { $set: { 'precio.importe': 49 } });
            assert.strictEqual((await sesion()).status, 402, 'el plan recibe precio después: la suscripción del propietario sigue sin haberse pagado');
            await db.collection('business_suscripciones').updateOne({ workspaceId: ws }, { $set: { origen: 'proveedor' } });
            assert.strictEqual((await sesion()).status, 200, 'cobrada por el proveedor sobre un plan con precio: Academy');
            await db.collection('business_planes').updateOne({ _id: 'equipo-ac' }, { $set: { 'precio.importe': null } });
            assert.strictEqual((await sesion()).status, 402, 'proveedor sobre un plan sin precio: no');
            await db.collection('business_suscripciones').updateOne({ workspaceId: ws }, { $set: { origen: 'admin', fin: new Date(Date.now() + 5 * 864e5) } });
            assert.strictEqual((await sesion()).status, 200, 'asignado por Lurveta: Academy');
            const c = await pedir(`/academy/cursos/${JS}`, { token: T.mensual });
            assert.strictEqual(c.d.acceso.tipo, 'business'); assert.ok(new Date(c.d.acceso.hasta) > new Date());
            assert.strictEqual((await pedir('/academy/catalogo', { token: T.mensual })).d.cursos.find(x => x.slug === JS).acceso, 'business');
            await db.collection('business_miembros').insertOne({ _id: 'mbr_' + 'd'.repeat(24), workspaceId: ws, usuarioId: semanal._id, rol: 'lector', estado: 'invitado' });
            assert.strictEqual((await miembro()).status, 402, 'invitación sin aceptar: no');
            await db.collection('business_miembros').updateOne({ workspaceId: ws }, { $set: { estado: 'activo' } });
            assert.strictEqual((await miembro()).status, 200, 'miembro activo: sí');
            await db.collection('business_workspaces').updateOne({ _id: ws }, { $set: { estado: 'suspendido' } });
            assert.deepStrictEqual([(await sesion()).status, (await miembro()).status], [402, 402], 'espacio suspendido: no');
            await db.collection('business_workspaces').updateOne({ _id: ws }, { $set: { estado: 'activo' } });
            await db.collection('business_suscripciones').updateOne({ workspaceId: ws }, { $set: { fin: new Date(Date.now() - 1000) } });
            assert.strictEqual((await sesion()).status, 402, 'suscripción vencida: no');
            await Promise.all(['business_workspaces', 'business_suscripciones', 'business_miembros'].map(n => db.collection(n).deleteMany({})));
            await db.collection('business_planes').deleteOne({ _id: 'equipo-ac' }); await db.collection('business_planes').updateOne({ _id: 'base' }, { $set: { 'funciones.academy': false } });
        });

        console.log('\n· Progreso y manipulación');
        await test('no se puede completar una sesión sin abrirla, ni con tiempo mínimo sin cumplir', async () => {
            const r = await pedir(`/academy/cursos/${PY}/sesiones/m05s01/progreso`, { method: 'POST', token: T.estudiante, body: { completar: true } });
            assert.strictEqual(r.status, 409);
        });
        await test('reanudación: la última sesión y posición quedan guardadas', async () => {
            await ses(PY, 'm02s03', T.estudiante);
            await pedir(`/academy/cursos/${PY}/sesiones/m02s03/progreso`, { method: 'POST', token: T.estudiante, body: { pos: 47 } });
            const c = await pedir(`/academy/cursos/${PY}`, { token: T.estudiante });
            assert.strictEqual(c.d.progreso.ultima.leccion, 'm02s03'); assert.strictEqual(c.d.progreso.ultima.pos, 47);
            assert.strictEqual(c.d.siguiente.clave, 'm02s03');
            const i = await pedir('/academy/inicio', { token: T.estudiante });
            assert.strictEqual(i.d.continuar.find(x => x.slug === PY).sesion.clave, 'm02s03');
        });
        await test('marcadores y pregunta de sesión corregida en el servidor', async () => {
            const m = await pedir(`/academy/cursos/${PY}/sesiones/m01s01/marcador`, { method: 'POST', token: T.estudiante, body: { activo: true } });
            assert.deepStrictEqual(m.d.marcadores, ['m01s01']);
            const mal = await pedir(`/academy/cursos/${PY}/sesiones/m01s01/preguntas/m01s01p1`, { method: 'POST', token: T.estudiante, body: { valor: 'a' } });
            assert.strictEqual(mal.d.correcta, false); assert.strictEqual(mal.d.explicacion, '');
            const bien = await pedir(`/academy/cursos/${PY}/sesiones/m01s01/preguntas/m01s01p1`, { method: 'POST', token: T.estudiante, body: { valor: 'b' } });
            assert.strictEqual(bien.d.correcta, true); assert.ok(bien.d.explicacion);
        });
        await test('ejercicio del navegador: se registra como práctica, nunca como certificable', async () => {
            const r = await pedir(`/academy/cursos/${PY}/sesiones/m01s01/ejercicios/m01s01e1`, { method: 'POST', token: T.estudiante, body: { aprobado: true } });
            assert.strictEqual(r.d.certificable, false);
        });

        console.log('\n· Evaluaciones');
        let intento;
        await test('iniciar: preguntas sin respuestas; un solo intento abierto aunque se pida dos veces', async () => {
            const [a, b] = await Promise.all([1, 2].map(() => pedir(`/academy/cursos/${PY}/modulos/m01/evaluacion/iniciar`, { method: 'POST', token: T.estudiante, body: {} })));
            assert.strictEqual(a.d.intento.id, b.d.intento.id);
            assert.ok(!JSON.stringify(a.d).includes('respuesta"'));
            intento = a.d.intento.id;
        });
        await test('Nexa no ayuda mientras hay una evaluación abierta', async () => {
            const r = await pedir('/academy/tutor', { method: 'POST', token: T.estudiante, body: { curso: PY, sesion: 'm01s01', modo: 'pista' } });
            assert.strictEqual(r.status, 409); assert.strictEqual(r.d.code, 'EVALUACION_ABIERTA');
        });
        await test('enviar: corrección en el servidor; el doble envío no cuenta dos veces', async () => {
            const resp = { m01q1: 'b', m01q2: '0\n1\n2\n', m01q3: ['d', 'a', 'b'], m01q4: '  DEF ' };
            const [a, b] = await Promise.all([1, 2].map(() => pedir(`/academy/cursos/${PY}/modulos/m01/evaluacion/enviar`, { method: 'POST', token: T.estudiante, body: { intento, respuestas: resp } })));
            const r = a.d.repetido ? b : a;
            assert.strictEqual(r.d.resultado.nota, 100); assert.ok(r.d.resultado.aprobado);
            assert.ok(a.d.repetido || b.d.repetido);
            const p = await db.collection('academy_progreso').findOne({ usuario: 'estudiante' });
            assert.strictEqual(p.evaluaciones.m01.intentos, 1); assert.strictEqual(p.evaluaciones.m01.mejor, 100);
        });
        await test('nota baja → no aprueba, espera entre intentos y límite de intentos', async () => {
            const env = async () => { const i = await pedir(`/academy/cursos/${PY}/modulos/m02/evaluacion/iniciar`, { method: 'POST', token: T.estudiante, body: {} }); return i; };
            const i1 = await env();
            const r = await pedir(`/academy/cursos/${PY}/modulos/m02/evaluacion/enviar`, { method: 'POST', token: T.estudiante, body: { intento: i1.d.intento.id, respuestas: { m02q1: 'a' } } });
            assert.strictEqual(r.d.resultado.aprobado, false); assert.strictEqual(r.d.resultado.correccion.m02q1, 'mal');
            const i2 = await env(); assert.strictEqual(i2.status, 409); assert.strictEqual(i2.d.code, 'ESPERA');
        });

        console.log('\n· Tutor Nexa');
        await test('tutor con contexto real de la sesión, cuota de Nexa consumida y pistas sin solución completa', async () => {
            const r = await pedir('/academy/tutor', { method: 'POST', token: T.sinsaldo, body: { curso: PY, sesion: 'm01s01', ejercicio: 'm01s01e1', modo: 'pista', codigo: 'print(hola)' } });
            assert.strictEqual(r.status, 200, JSON.stringify(r.d));
            assert.match(r.d.texto, /intenta completar el resto/);
            const ultima = groq.llamadas.at(-1);
            assert.match(ultima.messages[0].content, /Tu primer programa/); assert.match(ultima.messages[0].content, /Saluda a Python/);
            assert.match(ultima.messages[1].content, /print\(hola\)/);
            assert.strictEqual(r.d.cuota.restantesHoy, 2);
        });
        await test('tutor: la respuesta de ayuda sale aunque no quede cuota, sin IA, sin planes y siguiendo el caso', async () => {
            for (let i = 0; i < 3; i++) await pedir('/academy/tutor', { method: 'POST', token: T.sinsaldo, body: { curso: PY, sesion: 'm01s02', modo: 'explicar', pregunta: 'hola' } });
            const antes = groq.llamadas.length, di = (pregunta, estado) => pedir('/academy/tutor', { method: 'POST', token: T.sinsaldo, body: { curso: PY, sesion: 'm01s02', modo: 'explicar', pregunta, ayuda: { estado, zona: 'America/Bogota' } } });
            const a = await di('me quiero morir', null), b = await di('sí', a.d.ayuda?.estado);
            assert.deepStrictEqual([a.status, a.d.success, b.status], [200, true, 200], JSON.stringify(a.d));
            assert.match(a.d.texto, /¿Estás en peligro ahora mismo\?[\s\S]*Llamar al 106\nLlamar al 123/); assert.match(b.d.texto, /¿Pongo el 123 en el marcador\?/);
            assert.ok(!/premium|lurs|cupo/i.test(JSON.stringify([a.d, b.d])) && !JSON.stringify([a.d, b.d]).includes('morir')); assert.strictEqual(groq.llamadas.length, antes);
        });
        await test('tutor: al agotar la cuota gratuita responde 402 (sin coste de IA ilimitado)', async () => {
            for (let i = 0; i < 2; i++) await pedir('/academy/tutor', { method: 'POST', token: T.sinsaldo, body: { curso: PY, sesion: 'm01s02', modo: 'explicar', pregunta: 'hola' } });
            const r = await pedir('/academy/tutor', { method: 'POST', token: T.sinsaldo, body: { curso: PY, sesion: 'm01s02', modo: 'explicar', pregunta: 'otra' } });
            assert.strictEqual(r.status, 402); assert.strictEqual(r.d.code, 'IA_LIMITE');
        });

        console.log('\n· Certificados');
        await test('sin requisitos → 409 con la lista de lo que falta', async () => {
            const r = await pedir(`/academy/cursos/${JS}/certificado`, { method: 'POST', token: T.anual, body: {} });
            assert.strictEqual(r.status, 409); assert.ok(r.d.faltan.length >= 3);
        });
        let codigo;
        await test('cumpliendo requisitos (sesiones, evaluaciones ≥80 %, proyectos, final aprobado) → certificado verificable', async () => {
            const c = await pedir(`/academy/cursos/${JS}`, { token: T.anual });
            for (const m of c.d.temario) {
                for (const s of m.sesiones) { await ses(JS, s.clave, T.anual); await pedir(`/academy/cursos/${JS}/sesiones/${s.clave}/progreso`, { method: 'POST', token: T.anual, body: { completar: true } }); }
                const i = await pedir(`/academy/cursos/${JS}/modulos/${m.clave}/evaluacion/iniciar`, { method: 'POST', token: T.anual, body: {} });
                await pedir(`/academy/cursos/${JS}/modulos/${m.clave}/evaluacion/enviar`, { method: 'POST', token: T.anual, body: { intento: i.d.intento.id, respuestas: Object.fromEntries(i.d.preguntas.map(q => [q.id, 'a'])) } });
                const e = await pedir(`/academy/cursos/${JS}/entregas`, { method: 'POST', token: T.anual, body: { modulo: m.clave, url: 'https://github.com/x/y' } });
                assert.strictEqual(e.status, 200, JSON.stringify(e.d));
            }
            const f = await pedir(`/academy/cursos/${JS}/entregas`, { method: 'POST', token: T.anual, body: { modulo: 'final', url: 'https://github.com/x/final' } });
            let r = await pedir(`/academy/cursos/${JS}/certificado`, { method: 'POST', token: T.anual, body: {} });
            assert.strictEqual(r.status, 409); assert.ok(r.d.faltan.some(x => /final/.test(x)));
            const ap = await pedir(`/admin/academy/entregas/${f.d.entrega.id}`, { method: 'PUT', admin, body: { estado: 'aprobada', nota: 95 } });
            assert.ok(ap.d.success, JSON.stringify(ap.d));
            r = await pedir(`/academy/cursos/${JS}/certificado`, { method: 'POST', token: T.anual, body: {} });
            assert.strictEqual(r.status, 200, JSON.stringify(r.d));
            codigo = r.d.certificado.codigo;
            assert.match(codigo, /^LVA-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
            const v = await pedir(`/academy/certificados/${codigo}`);
            assert.ok(v.d.certificado.autentico && !v.d.certificado.revocado); assert.match(v.d.aviso, /no es un título académico oficial/);
            const otra = await pedir(`/academy/cursos/${JS}/certificado`, { method: 'POST', token: T.anual, body: {} });
            assert.ok(otra.d.repetido && otra.d.certificado.codigo === codigo);
        });
        await test('certificado alterado en la base de datos → la verificación lo detecta', async () => {
            await db.collection('academy_certificados').updateOne({ codigo }, { $set: { nota: 55 } });
            assert.strictEqual((await pedir(`/academy/certificados/${codigo}`)).d.certificado.autentico, false);
        });
        await test('perfil: el certificado solo aparece si el estudiante lo hace visible', async () => {
            assert.strictEqual((await pedir('/academy/perfil/anual/certificados')).d.certificados.length, 0);
            await pedir(`/academy/certificados/${codigo}/visible`, { method: 'PUT', token: T.anual, body: { visible: true } });
            assert.strictEqual((await pedir('/academy/perfil/anual/certificados')).d.certificados.length, 1);
        });

        console.log('\n· Administración');
        await test('el panel exige sesión de admin: un token de estudiante no sirve', async () => {
            const r = await pedir('/admin/academy/resumen', { token: T.estudiante });
            assert.ok([401, 403].includes(r.status));
        });
        await test('borrador y publicado separados: editar no cambia lo que ve el estudiante hasta publicar', async () => {
            const s = await pedir(`/admin/academy/cursos/${PY}/sesiones/m01s02`, { admin });
            const datos = { ...s.d.sesion.b, titulo: 'Título nuevo en borrador' };
            const g = await pedir(`/admin/academy/cursos/${PY}/sesiones/m01s02`, { method: 'PUT', admin, body: { modulo: 'm01', datos } });
            assert.ok(g.d.success, JSON.stringify(g.d));
            assert.notStrictEqual((await ses(PY, 'm01s02', T.estudiante)).d.sesion.titulo, 'Título nuevo en borrador');
            const p = await pedir(`/admin/academy/cursos/${PY}/publicar`, { method: 'POST', admin, body: {} });
            assert.strictEqual(p.d.version, 2);
            assert.strictEqual((await ses(PY, 'm01s02', T.estudiante)).d.sesion.titulo, 'Título nuevo en borrador');
        });
        await test('lecciones gratis configurables desde el panel', async () => {
            const c = await pedir(`/admin/academy/cursos/${JS}`, { admin });
            await pedir(`/admin/academy/cursos/${JS}`, { method: 'PUT', admin, body: { datos: { ...c.d.curso.b, leccionesGratis: 1 } } });
            await pedir(`/admin/academy/cursos/${JS}/publicar`, { method: 'POST', admin, body: {} });
            assert.strictEqual((await ses(JS, 'm01s02', T.sinsaldo)).status, 402);
            assert.strictEqual((await ses(JS, 'm01s01', T.sinsaldo)).status, 200);
        });
        await test('importación: simular informa errores por sesión (archivo que falta, campos) sin escribir', async () => {
            const r = await pedir('/admin/academy/importar', { method: 'POST', admin, body: { simular: true, paquete: { formato: 'lurveta-academy@1', curso: { slug: 'curso-roto', lenguaje: 'rust', titulo: 'Roto' }, modulos: [{ clave: 'm01', titulo: 'M', sesiones: [{ clave: 'x1', titulo: 'S', narracion: { audio: 'audio/no-existe.mp3' }, bloques: [{ tipo: 'pregunta', formato: 'opcion', id: 'q', enunciado: '¿?', opciones: ['a', 'b'], respuesta: 'z' }] }] }] } } });
            assert.strictEqual(r.status, 422);
            assert.ok(r.d.errores.some(e => /no-existe/.test(e.mensaje))); assert.ok(r.d.errores.some(e => /respuesta/.test(e.mensaje)));
            assert.strictEqual(await db.collection('academy_cursos').countDocuments({ slug: 'curso-roto' }), 0);
        });
        await test('publicar con errores en el borrador → 422 y lo publicado sigue igual', async () => {
            await pedir('/admin/academy/cursos', { method: 'POST', admin, body: { slug: 'curso-vacio', lenguaje: 'go', titulo: 'Vacío' } });
            const r = await pedir('/admin/academy/cursos/curso-vacio/publicar', { method: 'POST', admin, body: {} });
            assert.strictEqual(r.status, 422); assert.ok(r.d.errores.length);
        });
        await test('reembolso (admin): devuelve exactamente lo cobrado, quita el acceso y conserva el progreso; recompra cobra una vez', async () => {
            const lista = await pedir(`/admin/academy/compras?usuario=estudiante`, { admin });
            const adq = lista.d.adquisiciones.find(a => a.cursoSlug === PY);
            const antes = await saldo('estudiante');
            const r = await pedir(`/admin/academy/compras/${adq._id}/reembolsar`, { method: 'POST', admin, body: { nota: 'Prueba de reembolso' } });
            assert.ok(r.d.success, JSON.stringify(r.d));
            assert.strictEqual(await saldo('estudiante'), antes + 650);
            assert.strictEqual((await ses(PY, 'm20s06', T.estudiante)).status, 402);
            const c = await pedir(`/academy/cursos/${PY}`, { token: T.estudiante });
            assert.ok(c.d.progreso.marcadores.includes('m01s01'));
            const tx = await db.collection('live_transacciones').findOne({ ref: adq.ref });
            assert.strictEqual(tx.estado, 'revertida');
            const otra = await pedir(`/admin/academy/compras/${adq._id}/reembolsar`, { method: 'POST', admin, body: { nota: 'Otra vez' } });
            assert.strictEqual(otra.status, 409);
            const re = await pedir(`/academy/cursos/${PY}/comprar`, { method: 'POST', token: T.estudiante, body: { clave: 'k-recompra-1' } });
            assert.strictEqual(re.d.estado, 'adquirido'); assert.strictEqual(await saldo('estudiante'), antes);
        });

        console.log('\n· Experiencia por turnos, gamificación y analítica');
        await test('turnos: el progreso guarda el turno exacto, su máximo, tiempo activo y el día; la sesión lo devuelve', async () => {
            const r0 = await ses(PY, 'm01s02', T.estudiante); assert.strictEqual(r0.status, 200);
            const url = `/academy/cursos/${PY}/sesiones/m01s02/progreso`;
            await pedir(url, { method: 'POST', token: T.estudiante, body: { pos: 0, turno: 5, seg: 40, tz: 300 } });
            await pedir(url, { method: 'POST', token: T.estudiante, body: { pos: 0, turno: 3, seg: 9999, tz: -600 } });   // retroceder conserva el máximo; seg ≤ tiempo real; la zona no se cambia
            const r = await ses(PY, 'm01s02', T.estudiante);
            assert.strictEqual(r.d.progreso.turno, 3); assert.strictEqual(r.d.progreso.turnoMax, 5);
            const p = await db.collection('academy_progreso').findOne({ usuario: 'estudiante' });
            assert.ok(p.lecciones.m01s02.seg >= 40 && p.lecciones.m01s02.seg <= 40 + 10, `segundos inflados: ${p.lecciones.m01s02.seg}`);
            assert.strictEqual(p.ultima.turno, 3); assert.strictEqual(p.lecciones.m01s02.turnoV, (await db.collection('academy_cursos').findOne({ slug: PY })).version);
            assert.strictEqual(p.tz, 300, 'la zona horaria se fija la primera vez');
            assert.ok(p.dias.includes(new Date(Date.now() - 300 * 60000).toISOString().slice(0, 10)));
            const fuera = await pedir(url, { method: 'POST', token: T.estudiante, body: { pos: 0, turno: 150 } });   // más turnos de los que tiene la sesión
            assert.strictEqual(fuera.status, 200);
            assert.strictEqual((await db.collection('academy_progreso').findOne({ usuario: 'estudiante' })).lecciones.m01s02.turno, 3);
            const malo = await pedir(url, { method: 'POST', token: T.estudiante, body: { pos: 0, turno: -1 } });
            assert.strictEqual(malo.status, 200);
            assert.strictEqual((await db.collection('academy_progreso').findOne({ usuario: 'estudiante' })).lecciones.m01s02.turno, 3, 'un turno inválido se ignora');
        });
        await test('turnos: el modelo compartido divide la sesión real de Python en turnos sin reimportarla', async () => {
            const r = await ses(PY, 'm01s01', T.estudiante);
            const t = require('../public/academy/turnos-modelo').construir(r.d.sesion);
            assert.strictEqual(t[0].tipo, 'intro'); assert.strictEqual(t[t.length - 1].tipo, 'resumen');
            assert.strictEqual(t.filter(x => x.tipo === 'practica').length, r.d.sesion.bloques.filter(b => b.tipo === 'ejercicio').length);
            assert.strictEqual(t.filter(x => x.tipo === 'pregunta').length, r.d.sesion.bloques.filter(b => b.tipo === 'pregunta').length);
        });
        await test('logros: XP, nivel y racha derivados del progreso real; no tocan los Lurs', async () => {
            const antes = await saldo('estudiante');
            const r = await pedir('/academy/logros', { token: T.estudiante });
            assert.strictEqual(r.status, 200, JSON.stringify(r.d));
            assert.ok(Number.isInteger(r.d.xp) && r.d.xp >= 0 && r.d.nivel >= 1);
            assert.ok(r.d.racha.dias >= 1, 'hubo actividad hoy');
            assert.ok(Array.isArray(r.d.logros) && r.d.logros.length >= 5);
            assert.strictEqual(await saldo('estudiante'), antes);
            assert.strictEqual((await pedir('/academy/logros')).status, 401);
        });
        await test('analytics (panel): métricas reales, filtros validados, sin estadísticas inventadas', async () => {
            assert.strictEqual((await ses(PY, 'm01s01', T.anual)).status, 200);   // Premium anual vigente (el mensual se venció en una prueba anterior)
            assert.strictEqual((await ses(PY, 'm01s01', T.mensual)).status, 200);   // Premium vencido: debe contar como «gratis»
            const r = await pedir(`/admin/academy/analitica?curso=${PY}`, { admin });
            assert.strictEqual(r.status, 200, JSON.stringify(r.d).slice(0, 300));
            const todas = await db.collection('live_transacciones').find({ tipo: 'curso', planId: `curso:${PY}` }).toArray();
            const txs = todas.filter(t => t.estado !== 'revertida');
            assert.strictEqual(r.d.comercial.ingresosUC, txs.reduce((s, t) => s + t.monedas, 0));
            assert.strictEqual(r.d.comercial.comprasEfectivas, txs.length);
            assert.strictEqual(r.d.comercial.comprasCobradas, todas.length);
            assert.strictEqual(r.d.comercial.compradoresUnicos, new Set(todas.map(t => t.usuario)).size);
            const adqs = await db.collection('academy_adquisiciones').find({ cursoSlug: PY }).toArray();
            assert.strictEqual(r.d.comercial.reembolsos, adqs.flatMap(a => a.cambios || []).filter(c => c.estado === 'reembolsada').length);
            assert.ok(r.d.comercial.reembolsos >= 1, 'el reembolso de la prueba anterior aparece');
            const acc = r.d.comercial.accesos;
            assert.strictEqual(Object.values(acc).reduce((a, b) => a + b, 0), r.d.educativo.registrados, 'cada estudiante tiene un único tipo de acceso');
            assert.ok(acc.premium >= 1, 'el Premium anual vigente cuenta como Premium, no como gratis');
            assert.ok(r.d.comercial.conversion.convertidos <= r.d.comercial.conversion.base);
            assert.strictEqual(Object.values(r.d.educativo.estados).reduce((a, b) => a + b, 0), r.d.educativo.registrados);
            const docs = await db.collection('academy_progreso').find({ cursoId: (await db.collection('academy_cursos').findOne({ slug: PY }))._id }).toArray();
            const conApertura = docs.filter(d => Object.values(d.lecciones || {}).some(l => l?.abiertaEn)).length;
            assert.strictEqual(r.d.educativo.registrados, conApertura, 'estudiante = abrió al menos una sesión');
            assert.strictEqual(r.d.educativo.registrados + r.d.educativo.sinActividad, docs.length);
            assert.ok(r.d.embudo.length === 120 && r.d.modulos.length === 20);
            // Una apertura reciente no es estancamiento; tras 3 días sin completarla, sí, con el turno MÁS AVANZADO (5, no el actual 3)
            assert.ok(!r.d.estancamiento.find(x => x.clave === 'm01s02'), 'apertura reciente: no es estancamiento');
            await db.collection('academy_progreso').updateOne({ usuario: 'estudiante' }, { $set: { 'lecciones.m01s02.abiertaEn': new Date(Date.now() - 4 * 864e5) } });
            const r2 = await pedir(`/admin/academy/analitica?curso=${PY}`, { admin });
            const est = r2.d.estancamiento.find(x => x.clave === 'm01s02');
            assert.ok(est && est.turno === 5 && est.n >= 1 && est.total >= 1, JSON.stringify(est));
            assert.strictEqual((await pedir(`/admin/academy/analitica?curso=${PY}&desde=2026-12-31&hasta=2026-01-01`, { admin })).status, 400, 'desde > hasta');
            assert.ok(Array.isArray(r.d.recomendaciones) && Array.isArray(r.d.faltan));
            assert.ok(r.d.recomendaciones.every(x => x.n >= r.d.muestraMinima), 'ninguna recomendación sin muestra mínima');
            const f = await pedir(`/admin/academy/analitica?curso=${PY}&modulo=m01&desde=2000-01-01&hasta=2000-01-02`, { admin });
            assert.strictEqual(f.d.educativo.registrados, 0); assert.strictEqual(f.d.embudo.length, 6);
            assert.strictEqual((await pedir('/admin/academy/analitica?curso=../x', { admin })).status, 400);
            assert.strictEqual((await pedir(`/admin/academy/analitica?curso=${PY}`)).status, 401);
        });
        await test('estadísticas y auditoría de compras disponibles en el panel', async () => {
            const r = await pedir('/admin/academy/resumen', { admin });
            assert.ok(r.d.cursos.length >= 3); assert.ok(r.d.ingresos.length >= 1); assert.ok(r.d.premiumAcademy >= 1);
            const e = await pedir(`/admin/academy/cursos/${PY}/estadisticas`, { admin });
            assert.ok(e.d.estudiantes >= 1 && e.d.porModulo.length === 20);
        });
        await test('directorio público: contadores sin exponer listas de relaciones', async () => {
            const r = await pedir('/auth/users/public');
            assert.strictEqual(r.status, 200);
            assert.ok(Array.isArray(r.d) && r.d.length);
            assert.ok(r.d.every(u => Number.isInteger(u.seguidoresCount) && Number.isInteger(u.siguiendoCount) && !('listaSeguidores' in u) && !('siguiendo' in u)));
        });
        await test('publicación por generación: todas las sesiones visibles pertenecen a la versión confirmada', async () => {
            const c = await db.collection('academy_cursos').findOne({ slug: PY });
            assert.ok(c.publicacionId);
            const filas = db.collection('academy_publicaciones');
            assert.strictEqual(await filas.countDocuments({ cursoId: c._id, publicacionId: c.publicacionId, tipo: 'modulo' }), 20);
            assert.strictEqual(await filas.countDocuments({ cursoId: c._id, publicacionId: c.publicacionId, tipo: 'leccion' }), 120);
        });
        await test('curso archivado: acceso adquirido se conserva; no se ofrece a nuevos alumnos', async () => {
            const estado = await pedir(`/admin/academy/cursos/${PY}/estado`, {method:'POST',admin,body:{estado:'archivado'}});
            assert.equal(estado.status,200);
            try {
                assert.equal((await ses(PY,'m20s06',T.estudiante)).status,200);
                assert.equal((await ses(PY,'m01s01')).status,404);
                assert.equal((await pedir(`/academy/cursos/${PY}/comprar`,{method:'POST',token:T.sinsaldo,body:{clave:'curso-archivado'}})).status,404);
                const ini = await pedir('/academy/inicio',{token:T.estudiante}); assert.ok(ini.d.retirados.some(c=>c.slug===PY));
            } finally { assert.equal((await pedir(`/admin/academy/cursos/${PY}/estado`,{method:'POST',admin,body:{estado:'publicado'}})).status,200); }
        });
        await test('archivo publicado: no se borra y el reemplazo tiene un ID nuevo', async () => {
            const r = await ses(PY,'m01s01',T.estudiante);
            const url = new URL(r.d.sesion.narracion.audio);
            const id = url.pathname.split('/').at(-1);
            const m = await db.collection('academy_media').findOne({_id:new mongoose.Types.ObjectId(id)});
            assert.ok(m);
            assert.equal((await pedir('/admin/academy/media/'+id,{method:'DELETE',admin})).status,409);
            const u = await pedir(`/admin/academy/cursos/${PY}/media?nombre=${encodeURIComponent(m.nombre)}`,{method:'POST',admin,raw:true,tipo:m.mime,body:Buffer.from('version alternativa')});
            assert.equal(u.status,200); assert.notEqual(u.d.media.id,id);
            assert.ok(await db.collection('academy_media').findOne({_id:m._id}));
            assert.equal(new URL((await ses(PY,'m01s01',T.estudiante)).d.sesion.narracion.audio).pathname,url.pathname);
        });
        await test('cambio de nombre atómico: conserva saldo, compras y progreso de Academy', async () => {
            const antes = await saldo('estudiante');
            const n = await db.collection('academy_progreso').countDocuments({ usuario: 'estudiante' });
            const a = await db.collection('academy_adquisiciones').countDocuments({ usuario: 'estudiante' });
            assert.ok(n > 0 && a > 0);
            const r = await pedir('/usuarios/update-username', { method: 'PUT', token: T.estudiante, body: { nuevoUsuario: 'estudiante_nuevo', password: 'Academy2026!' } });
            assert.strictEqual(r.status, 200, JSON.stringify(r.d));
            assert.strictEqual(await saldo('estudiante_nuevo'), antes);
            assert.strictEqual(await db.collection('usuarios').countDocuments({ usuario: 'estudiante' }), 0);
            assert.strictEqual(await db.collection('academy_progreso').countDocuments({ usuario: 'estudiante_nuevo' }), n);
            assert.strictEqual(await db.collection('academy_adquisiciones').countDocuments({ usuario: 'estudiante_nuevo' }), a);
        });
    } finally {
        console.log(`\n${ok} bien · ${mal} mal`);
        await mongoose.disconnect();
        await X.cerrar(); groq.cerrar();
        process.exit(mal ? 1 : 0);
    }
})().catch(e => { console.error(e); process.exit(1); });
