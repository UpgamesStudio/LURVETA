/**
 * Los encargos largos de la app pública: a quién se los deja el plan (sin red) y el plan de pasos contra MongoDB en memoria.
 * Autónomo: `node test/nexaEncargos.test.js`.
 */
'use strict';
const P = require('../modulos/nexus/planApp');
let bien = 0, mal = 0; const nota = (ok, n, det) => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || det === undefined ? '' : `\n      ${JSON.stringify(det)}`}`); };
const DIA = 864e5, luego = new Date(Date.now() + 20 * DIA), antes = new Date(Date.now() - DIA);
const CUENTAS = { jefe: {}, ana: { avanzadoHasta: luego, planHasta: luego }, beto: { planHasta: luego }, caro: { avanzadoHasta: antes }, dani: {} };
const publica = { headers: { 'x-nexa-canal': 'publica' } }, prueba = { headers: {} };

(async () => {
    const con = (mas = {}) => P.encargos({ esDueno: async u => u === 'jefe', cuenta: async u => CUENTAS[u], env: { NEXA_PUBLICA: '1' }, existe: true, ...mas }), si = con();
    console.log('Quién puede encargar');
    nota(JSON.stringify(await si('ana', publica)) === JSON.stringify({ mes: 30, espera: 3, minutos: 30, consultas: 40, centavos: 10 }), 'con Avanzado, 30 al mes y hasta 30 minutos cada uno');
    nota(!(await si('beto', publica)) && !(await si('caro', publica)) && !(await si('dani', publica)), 'con Premium, con Avanzado vencido o gratis, no');
    nota(!(await si('ana', prueba)) && !!(await si('ana')), 'fuera de la app pública no; cuando le toca su turno, sí');
    nota(!(await si('caro')), 'si el plan venció esperando turno, no sigue gastando');
    nota(JSON.stringify(await si('jefe', prueba)) === '{}' && !(await si('jefe', publica)), 'el dueño: sin tope de plan en su versión de prueba, y como cualquiera en la pública');
    nota(!(await con({ env: {} })('ana', publica)) && !(await con({ existe: false })('ana', publica)), 'con la pública cerrada, o mientras no esté probada, no la usa nadie');
    nota(P.publico({ avanzadoHasta: luego }).funciones.some(f => f.id === 'encargos') === P.FUNCIONES.find(f => f.id === 'encargos').existe, 'el plan solo la ofrece cuando existe');
    const roto = con({ cuenta: async () => { throw new Error('base caída'); } }); let cayo = false; try { await roto('ana', publica); } catch (_) { cayo = true; } nota(cayo, 'si no se puede averiguar el plan, no se da por bueno');

    console.log('\nEl plan de pasos');
    const mongoose = require('mongoose'), { MongoMemoryServer } = require('mongodb-memory-server'), m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri('encargos'));
    const F = require('../modulos/casa/fila'), C = require('../modulos/casa/cerebro'); await F.indices();
    const casa = await F.crearCasa('ana', 'Casa'), quien = await F.entrar(casa.clave, '127.0.0.1');
    await F.encargar('ana', { orden: 'búscame tres portátiles baratos', pedido: 'pedido-plan-1' }, P.ENCARGOS);
    let e = await F.tomar(quien, async () => P.ENCARGOS); const TRES = ['Buscar los modelos', 'Mirar precios en seis tiendas', 'Hacerte la tabla'];
    nota(C.validar({ accion: 'plan', pasos: ['uno'] }, e).error && C.validar({ accion: 'plan', pasos: 'x' }, e).error && C.validar({ accion: 'plan', pasos: Array(9).fill('Hacer algo') }, e).pasos.length === 6, 'el plan lleva entre 2 y 6 pasos');
    e = await F.planear(e, C.validar({ accion: 'plan', pasos: TRES }, e).pasos); let v = await F.ver('ana', e._id);
    nota(v.pasos.map(p => p.estado).join() === 'va,falta,falta' && v.pasos.map(p => p.texto).join() === TRES.join(), 'el celular ve el que va y los que faltan', v.pasos);
    nota(!!C.validar({ accion: 'plan', pasos: TRES }, e).error, 'el plan se hace una sola vez');
    e = await F.paso(e, TRES[1]); await F.detalle(e, 'Voy por la cuarta'); v = await F.ver('ana', e._id);
    nota(v.pasos.map(p => p.estado).join() === 'ok,va,falta' && v.pasos[1].detalle === 'Voy por la cuarta', 'al pasar al segundo: «2 de 3»', v.pasos);
    nota(/3\. Hacerte la tabla \(falta\)/.test(C.mensajes(e, null, [])[1].content), 'y ella misma recuerda lo que le falta');
    e = await F.paso(e, TRES[2]); e = await F.paso(e, 'Revisar los precios otra vez'); v = await F.ver('ana', e._id); nota(v.pasos.length === 4 && v.pasos[3].estado === 'va', 'un paso de más no daña la cuenta', v.pasos);
    await F.terminar(e, { ok: true, texto: 'Listo.' }); v = await F.ver('ana', e._id); nota(v.estado === 'listo' && v.pasos.every(p => p.estado === 'ok'), 'al terminar, todos hechos', v.pasos);
    await F.encargar('ana', { orden: 'averigua becas en Colombia', pedido: 'pedido-plan-2' }, P.ENCARGOS); e = await F.tomar(quien, async () => P.ENCARGOS); e = await F.planear(e, TRES); await F.terminar(e, { ok: true, texto: 'Terminé antes.' }); v = await F.ver('ana', e._id);
    nota(v.pasos.length === 1, 'si termina antes, no quedan pasos pendientes a la vista', v.pasos);

    const v0 = await F.encargar('ana', { orden: 'busca becas de música', pedido: 'pedido-vencido' }, P.ENCARGOS), llamadas = [];
    nota(await F.tomar(quien, async u => { llamadas.push(u); return null; }) === null && llamadas.join() === 'ana' && (await F.ver('ana', v0.id)).motivo === 'SIN_PLAN', 'con casa propia y el plan vencido, lo que quedó en la fila tampoco se trabaja'); await F.borrar('ana', v0.id);

    console.log('\nLo que lee el celular (EncargosNexa.java de la 0.7)');
    await F.encargar('ana', { orden: 'compárame tres celulares y hazme una tabla', pedido: 'pedido-plan-3' }, P.ENCARGOS); e = await F.tomar(quien, async () => P.ENCARGOS); e = await F.planear(e, TRES); await F.guardar(e, { nombre: 'tabla.csv', tipo: 'text/csv', datos: Buffer.from('Modelo,Precio\nA,900000\n') });
    const fecha = x => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x), junto = x => JSON.parse(JSON.stringify(x)); v = junto((await F.lista('ana')).find(x => x.estado === 'trabajando'));
    nota(typeof v.id === 'string' && v.orden && v.motivo === null && v.topes.minutos === 30 && typeof v.usado.minutos === 'number' && v.resultado === null && fecha(v.creado) && fecha(v.cambiado) && v.pasos.every(p => p.texto && typeof p.detalle === 'string' && ['ok', 'va', 'falta'].includes(p.estado)), 'el que va, con los nombres y las fechas que espera', v);
    await F.terminar(e, { ok: true, texto: 'El A es el más barato.' }); v = junto(await F.ver('ana', e._id)); nota(v.resultado.texto === 'El A es el más barato.' && fecha(v.terminado) && v.archivos.length === 1 && v.archivos[0].nombre.endsWith('.csv') && (await F.archivoDe('ana', v.archivos[0].id)).nombre === 'tabla.csv', 'el listo, con su texto y su tabla', v);
    v = junto(await F.mover('ana', (await F.encargar('ana', { orden: 'busca cursos de inglés', pedido: 'pedido-plan-4' }, P.ENCARGOS)).id, 'pausar')); nota(v.estado === 'pausa' && v.motivo === 'PERSONA', 'el que pausó la persona, con su motivo', v);
    const dice = ['PERSONA', 'TOPE_MINUTOS', 'TOPE_CONSULTAS', 'TOPE_CENTAVOS', 'TOPE_DIA', 'SIN_PLAN', 'PERMISO_VENCIDO', 'SE_CORTO_VARIAS', 'NO_SE_SI_SALIO'], hay = [...require('fs').readFileSync(require.resolve('../modulos/casa/fila'), 'utf8').matchAll(/estado: 'pausa', motivo: '([A-Z_]+)'/g)].map(x => x[1]);
    nota(hay.length >= 4 && hay.every(x => dice.includes(x)), 'todo motivo de pausa tiene su frase en el celular', hay);
    await mongoose.disconnect(); await m.stop();
    console.log(`\n${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
