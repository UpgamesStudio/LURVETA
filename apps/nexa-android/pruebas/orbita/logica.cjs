/**
 * Órbita · lo que no necesita pantalla: la geometría del aro, el dial y las piezas, y las reglas de «antes de enviar».
 *   node apps/nexa-android/pruebas/orbita/logica.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
for (const f of ['nucleo.js', 'orden.js', 'recordatorios.js', 'ayuda.js', 'camara.js', 'mensajes.js', 'conversa.js', 'terminos.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../../www/orbita', f), 'utf8'), { filename: f });
const O = globalThis.Orbita, casi = (a, b, m) => assert.ok(Math.abs(a - b) < .6, `${m || ''} ${a} ≠ ${b}`);
let bien = 0, mal = 0; const pruebas = []; const prueba = (n, f) => pruebas.push([n, f]);

prueba('el arco empieza y acaba donde dice, y el círculo completo se dibuja', () => {
  assert.strictEqual(O.arco(100, 100, 50, 0, 90), 'M150 100A50 50 0 0 1 100 150');
  assert.match(O.arco(0, 0, 10, 0, 270), /A10 10 0 1 1/);
  assert.strictEqual(O.arco(0, 0, 10, -90, 270).split('M').length, 3); assert.ok(!O.arco(0, 0, 10, -90, 270).includes('Z'), 'cerrar el trazo pinta una raya por el medio');
  assert.strictEqual(O.arco(0, 0, 10, 5, 5), '');
});
prueba('la voz no pinta marcas encima del hueco', () => {
  const m = O.marcas(0, 0, 156, 16, -45, 9, .7, .6), n = (m.fuertes + m.quietas).split('M').slice(1);
  assert.ok(n.length > 60 && n.length < 72);
  for (const l of n) { const [x, y] = l.split('L')[0].split(' ').map(Number), g = O.modulo(Math.atan2(y, x) * 180 / Math.PI + 45, 360); assert.ok(g > 12 && g < 348, 'marca en el hueco: ' + g); }
});
prueba('el dial pone la elegida en el centro y las vecinas a los lados', () => {
  const g = O.DIAL.normal, c = O.lugarDial(0, g);
  casi(404 + c.x, 404 - 226 + 4); casi(c.y, 0); assert.strictEqual(c.z, 48); assert.ok(c.elegida);
  const abajo = O.lugarDial(1, g), arriba = O.lugarDial(-1, g);
  assert.ok(abajo.y > 60 && arriba.y < -60 && abajo.z === 23 && abajo.o === .7); assert.strictEqual(O.lugarDial(3, g), null);
});
prueba('los cuatro tramos se llenan en orden', () => {
  const a = O.arcosProgreso(2.5);
  assert.deepStrictEqual(a.lista.map(x => Math.round(x.lleno - x.a)), [76, 76, 38, 0]); assert.strictEqual(a.punto, a.lista[2].a + 38);
  assert.strictEqual(O.arcosProgreso(4).lista[3].lleno, O.arcosProgreso(4).lista[3].b);
});
prueba('la pieza tiene el hueco y el punto arriba a la derecha', () => { const p = O.capsula(200, 62, 2.6, 31); assert.ok(p.punto[0] > 185 && p.punto[1] < 12); casi(p.punto[2], 4.55); });

const { entiende, partes, salida } = O.orden;
prueba('entiende «espera» dicho por la persona', () => { for (const t of ['espera', 'Espera, espera', 'no, para', 'cancélalo', 'no lo envíes']) assert.strictEqual(entiende(t, '').tipo, 'espera', t); });
prueba('no confunde la voz de Nexa con la de la persona', () => {
  assert.strictEqual(entiende('le escribo a camila rojas', 'Le escribo a Camila Rojas'), null);
  assert.strictEqual(entiende('dile que me espera en la puerta', 'Dile que me espera en la puerta'), null);
  assert.strictEqual(entiende('ya voy para allá', 'Ya voy para allá'), null);
  assert.strictEqual(entiende('me espera en la puerta espera', 'me espera en la puerta').tipo, 'espera');
});
prueba('entiende un cambio de persona y «envíalo»', () => { assert.deepStrictEqual(entiende('cambia Camila por Tomás', ''), { tipo: 'cambia', de: 'camila', a: 'tomas' }); assert.strictEqual(entiende('envíalo', '').tipo, 'ya'); assert.strictEqual(entiende('qué bonito día', ''), null); });
prueba('separa la orden en a quién, por dónde y qué dice', () => {
  assert.deepStrictEqual(partes('Nexa, escríbele a Camila Rojas por whatsapp que ya voy para allá'), [['Escríbele a'], [{ p: 'Camila Rojas' }], ['por', { p: 'WhatsApp' }], [{ p: 'Ya voy para allá' }]]);
  assert.deepStrictEqual(partes('dile a Tomás que ya voy'), [['Dile a'], [{ p: 'Tomás' }], [{ p: 'Ya voy' }]]);
  assert.deepStrictEqual(partes('llama a Camila'), [['Llama a'], [{ p: 'Camila' }]]); assert.deepStrictEqual(partes('abre Lurveta'), [['Abre'], [{ p: 'Lurveta' }]]);
  assert.deepStrictEqual(partes('escríbele a'), [['Escríbele a']]); assert.deepStrictEqual(partes('sube el brillo'), [['Sube el brillo']]); assert.deepStrictEqual(partes(''), []);
});

/** Reloj y voz de mentira: el tiempo solo pasa cuando la prueba lo dice. */
function banco(o = {}) {
  let t = 0, n = 0; const cola = new Map(), hechos = [], dichos = [];
  const pon = (f, ms) => { cola.set(++n, { en: t + ms, f }); return n; }, respira = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  async function pasa(ms) { const fin = t + ms; await respira(); for (;;) { const s = [...cola].filter(([, c]) => c.en <= fin).sort((a, b) => a[1].en - b[1].en)[0]; if (!s) break; t = Math.max(t, s[1].en); cola.delete(s[0]); s[1].f(); await respira(); } t = fin; }
  const s = salida({ textos: ['Le escribo a Camila', 'por WhatsApp', 'Ya voy'], ahora: () => t, pon, quita: id => cola.delete(id), callar: () => hechos.push('callar'), hablar: x => { dichos.push(x); return o.hablar ? o.hablar(x, pon) : new Promise(ok => pon(() => ok(true), 1000)); }, enviar: x => hechos.push(['enviar', ...x]), alCambio: e => hechos.push(e.fase), ...o.mas });
  return { s, pasa, hechos, dichos, enviados: () => hechos.filter(Array.isArray) };
}
prueba('la cuenta empieza al terminar de leer, y sale a los 3 segundos', async () => {
  const b = banco(); b.s.lee(); await b.pasa(2900); assert.strictEqual(b.s.fase, 'lee'); assert.strictEqual(b.s.pieza, 2); assert.strictEqual(b.s.avance(), 0);
  await b.pasa(200); assert.strictEqual(b.s.fase, 'cuenta'); assert.strictEqual(b.s.faltan, 3); await b.pasa(1500); assert.strictEqual(b.s.faltan, 2); assert.strictEqual(b.enviados().length, 0);
  await b.pasa(1500); assert.deepStrictEqual(b.enviados(), [['enviar', 'Le escribo a Camila', 'por WhatsApp', 'Ya voy']]); await b.pasa(9000); assert.strictEqual(b.enviados().length, 1);
});
prueba('con lector de pantalla espera 8 segundos', async () => { const b = banco({ mas: { segundos: O.orden.SEGUNDOS_LECTOR } }); b.s.lee(); await b.pasa(10900); assert.strictEqual(b.enviados().length, 0); await b.pasa(300); assert.strictEqual(b.enviados().length, 1); });
prueba('«espera» la para mientras lee y mientras cuenta', async () => {
  for (const ms of [1500, 4500]) { const b = banco(); b.s.lee(); await b.pasa(ms); b.s.oye('espera'); assert.strictEqual(b.s.fase, 'espera'); await b.pasa(60000); assert.strictEqual(b.enviados().length, 0); }
});
prueba('la propia voz de Nexa no la para ni la adelanta', async () => { const b = banco(); b.s.lee(); await b.pasa(100); assert.strictEqual(b.s.oye('le escribo a camila'), null); assert.strictEqual(b.s.fase, 'lee'); });
prueba('cambiar una pieza vuelve a leer todo y cuenta desde cero', async () => {
  const b = banco(); b.s.lee(); await b.pasa(5000); b.s.cambia(0, 'Le escribo a Tomás'); await b.pasa(2900); assert.strictEqual(b.s.fase, 'lee'); assert.strictEqual(b.enviados().length, 0);
  await b.pasa(3200); assert.deepStrictEqual(b.enviados(), [['enviar', 'Le escribo a Tomás', 'por WhatsApp', 'Ya voy']]); assert.strictEqual(b.dichos.filter(x => x === 'Ya voy').length, 2);
});
prueba('decir «cambia Camila por Tomás» para la cuenta y avisa a la pantalla', async () => { const b = banco(); b.s.lee(); await b.pasa(4000); assert.strictEqual(b.s.oye('cambia Camila por Tomás').tipo, 'cambia'); await b.pasa(60000); assert.strictEqual(b.enviados().length, 0); });
prueba('si la voz falla o nunca avisa, no sale nada sola', async () => {
  for (const hablar of [() => Promise.resolve(false), () => Promise.reject(new Error('sin voz')), () => new Promise(() => {})]) { const b = banco({ hablar }); b.s.lee(); await b.pasa(120000); assert.strictEqual(b.s.fase, 'muda'); assert.strictEqual(b.enviados().length, 0); b.s.yaMismo(); assert.strictEqual(b.enviados().length, 1); }
});
prueba('«Enviar ya» sale una sola vez', async () => { const b = banco(); b.s.lee(); await b.pasa(500); b.s.yaMismo(); b.s.yaMismo(); b.s.oye('envíalo'); await b.pasa(60000); assert.strictEqual(b.enviados().length, 1); });

// Recordatorios y citas
const { recordatorio: R } = O, p = x => ({ p: x });
prueba('el punto del reloj cae en su hora y el dedo lo devuelve', () => {
  assert.strictEqual(R.angulo(12), -90); assert.strictEqual(R.angulo(15), 0); assert.strictEqual(R.angulo(3, 30), 15); assert.strictEqual(R.angulo(0), -90);
  for (let m = 0; m < 720; m += 5) assert.strictEqual(R.deAngulo(R.angulo(Math.floor(m / 60), m % 60)), m);
  assert.strictEqual(R.deAngulo(-90.4), 0); assert.strictEqual(R.deAngulo(178), 535);
});
prueba('las horas se escriben y se dicen bien', () => {
  assert.strictEqual(R.corta(15), '3:00 p. m.'); assert.strictEqual(R.corta(0, 5), '12:05 a. m.'); assert.strictEqual(R.corta(12), '12:00 p. m.');
  assert.strictEqual(R.dicha(15), 'las 3 de la tarde'); assert.strictEqual(R.dicha(13, 5), 'la 1 y 5 de la tarde'); assert.strictEqual(R.dicha(12), 'las 12 del mediodía'); assert.strictEqual(R.dicha(20, 0), 'las 8 de la noche'); assert.strictEqual(R.dicha(3), 'las 3 de la madrugada');
  assert.strictEqual(R.rato(40), '40 min'); assert.strictEqual(R.rato(60, true), '1 hora'); assert.strictEqual(R.rato(95), '1 h 35 min'); assert.strictEqual(R.rato(1), '1 min'); assert.strictEqual(R.rato(4320), '3 días');
});
prueba('separa un recordatorio en día, hora y qué', () => {
  assert.deepStrictEqual(O.orden.partes('nexa, mañana a las 3 tengo que entregar una tarea, recuérdamelo'), [[p('Mañana'), 'a las', p('3')], ['tengo que'], [p('entregar una tarea')], ['recuérdamelo']]);
  assert.deepStrictEqual(R.partes('recuérdame llamar a Juan el viernes a las 10 y media de la mañana'), [['Recuérdame'], [p('llamar a Juan')], [p('El viernes'), 'a las', p('10 y media de la mañana')]]);
  assert.deepStrictEqual(R.partes('Avísame mañana a las 6:30 p. m. que saque la ropa')[1], [p('Mañana'), 'a las', p('6:30 p. m.')]);
  assert.deepStrictEqual(R.partes('recuérdame'), [['Recuérdame']]);
  assert.strictEqual(R.partes('busca relojes de mañana'), null); assert.deepStrictEqual(O.orden.partes('dile a Tomás que mañana llego tarde')[1], [p('Tomás')]);
  assert.deepStrictEqual(O.orden.partes('dile a Tomás que tengo que salir mañana a las 3')[1], [p('Tomás')], 'un mensaje que habla de horas no es un recordatorio');
});
prueba('lo que Nexa dice de un recordatorio suena natural', () => {
  const t = { dia: 'Mañana', hora: 15, minuto: 0, texto: 'Entregar una tarea' }, d = R.di;
  assert.strictEqual(d.guardado(t), 'Listo. Mañana a las 3 de la tarde te recuerdo entregar una tarea.');
  assert.strictEqual(d.guardado({ dia: 'El viernes', hora: 10, minuto: 30, texto: 'Odontología', cita: true, antes: 60 }), 'Anoté odontología el viernes a las 10 y 30 de la mañana. Te aviso una hora antes y otra vez a la hora.');
  assert.strictEqual(d.suena({ ...t, nombre: 'Jhonatan' }), 'Jhonatan, son las 3. Tienes que entregar una tarea. Di listo, o en 10 minutos.'); assert.match(d.suena({ ...t, hora: 13 }), /^Es la 1\. /); assert.match(d.suena({ ...t, hora: 13, nombre: 'Ana' }), /^Ana, es la 1\. /);
  assert.strictEqual(d.falta({ dia: 'Mañana' }), '¿A qué hora te aviso mañana?'); assert.strictEqual(d.lista({ dias: [] }), 'No tienes nada pendiente.');
  assert.strictEqual(d.lista({ dias: [{ dia: 'Hoy', items: [{ texto: 'Llamar al taller', hora: 18 }] }, { dia: 'Mañana', items: [t] }] }), 'Tienes 2. Hoy a las 6 de la tarde, llamar al taller. Mañana a las 3 de la tarde, entregar una tarea.');
});

// Emergencia, cámara, mensajes y conversar
prueba('pedir ayuda es la frase entera; «ayúdame a…» es una orden normal', () => {
  for (const t of ['ayuda', 'Nexa, ayuda', '¡Auxilio!', 'nexa socorro', 'emergencia.']) assert.ok(O.ayuda.es(t), t);
  assert.deepStrictEqual(O.ayuda.pide('nexa ayuda llama a mi hermana Marta'), { palabra: 'ayuda', quien: 'mi hermana Marta', llama: true }); assert.strictEqual(O.ayuda.pide('ayuda, llama al vecino').quien, 'vecino');
  for (const t of ['ayúdame a buscar un reloj', 'necesito ayuda con la tarea', 'ayuda a mi mamá con el correo', 'busca ayuda para dormir', 'dile a Marta que pido ayuda', '', 'nexa', 'llama a emergencias']) assert.ok(!O.ayuda.es(t), t);
  assert.deepStrictEqual(O.orden.partes('ayuda, llama a marta'), [[p('Ayuda')], ['llama a'], [p('Marta')]]); assert.deepStrictEqual(O.orden.partes('ayuda llama'), [[p('Ayuda')], ['llama a']]);
});
prueba('lo que Nexa dice en una emergencia es corto y claro', () => {
  const d = O.ayuda.di, l = ['Marta Gil', 'Andrés Peña', 'Inés Mora'];
  assert.strictEqual(O.ayuda.juntos(l), 'Marta, Andrés e Inés'); assert.strictEqual(O.ayuda.juntos(['Ana Gil', 'Ana Rey']), 'Ana Gil y Ana Rey');
  assert.strictEqual(d.llama({ nombre: 'Marta Gil', ubicacion: 'enviada' }), 'Llamo a Marta Gil. Ya mandé tu ubicación.'); assert.strictEqual(d.sigue({ nombre: 'Marta Gil', siguiente: 'Andrés Peña' }), '¿Pudiste hablar con Marta? Si no me dices nada, llamo a Andrés Peña.');
  assert.strictEqual(d.falsa({ contactos: ['Marta Gil'] }), 'Paré. Ya le avisé a Marta que fue una falsa alarma.'); assert.match(d.marcador({}), /123.*abajo en el centro/);
  assert.match(d.prueba({ pruebas: [{ txt: 'Te oigo', bien: true }, { txt: 'Falta el permiso de ubicación', bien: false }] }), /1 de 2\. No llamé ni escribí a nadie\. Falta el permiso/);
});
prueba('un billete se dice como se habla y nunca como auténtico', () => {
  const d = O.camara.di; assert.strictEqual(d.billete({ valor: 50000 }), 'Parece un billete de 50 mil pesos.'); assert.match(d.billete({ valor: 2000, primera: true }), /2 mil pesos\. Leo el número, pero no sé si es auténtico/);
  assert.strictEqual(O.camara.plata(1234567), '1.234.567'); assert.strictEqual(d.frente({ titulo: 'Una mesa', cosas: [{ txt: 'Un pocillo', hora: 1 }, { txt: 'Unas llaves', hora: 10, nota: 'cerca' }] }), 'Una mesa. Un pocillo, a la 1. Unas llaves, a las 10, cerca.');
});
prueba('los mensajes se cuentan y se describen, también sin texto', () => {
  const M = O.mensajes; assert.strictEqual(M.di.quien({ chats: [{ nombre: 'Marta', app: 'WhatsApp', n: 3 }, { nombre: 'Taller', app: 'WhatsApp Business', n: 1, audio: true }] }), 'Te escribieron dos. Marta, tres mensajes por WhatsApp. Taller, un audio por WhatsApp Business.');
  assert.strictEqual(M.di.quien({ chats: [] }), 'No tienes mensajes nuevos.'); assert.strictEqual(M.texto({ de: 'Andrés', clase: 'foto' }), 'Andrés: Una foto'); assert.strictEqual(M.segundos(84), '1:24');
  assert.strictEqual(M.di.audio(), 'El último mensaje de este chat es un audio. ¿Deseas escucharlo?');
});
prueba('se contesta como se habla', () => {
  const e = O.conversa.entiende;
  for (const [k, t, a] of [['msAudio', 'sí', 'si'], ['msAudio', 'dale, ponlo', 'si'], ['msAudio', 'no, ahora no', 'no'], ['msAudio', 'mejor después', 'no'], ['msLee', 'respóndele que ya voy', 'responder'], ['msLee', '¿cómo así?', 'repetir'], ['msLee', 'no le respondas, sigue', 'siguiente'],
    ['aySigue', 'sí, ya hablé', 'hable'], ['aySigue', 'no contestó', 'siguiente'], ['aySigue', 'no', 'siguiente'], ['ayVolumen', 'no, fue sin querer', 'no'], ['ayVolumen', 'ayuda', 'ya'], ['aySinSenal', 'haz ruido', 'ruido'], ['ayNadie', 'sí', 'si'], ['ayNadie', 'llama a la policía', 'si'], ['ayBien', 'sí, avísales', 'avisar'], ['ayBien', 'no', 'no'],
    ['camMirar', '¿de cuánto es este billete?', 'billete'], ['camMirar', 'qué tengo al frente', 'frente'], ['camMirar', 'léeme esta carta', 'papel'], ['camDuda', 'ya', 'otra'], ['camDuda', 'prende la linterna', 'segundo'], ['camBillete', 'otro', 'otro'], ['camBillete', 'no más, gracias', 'cerrar'],
    ['recSuena', 'listo', 'listo'], ['recSuena', 'en diez minutos', 'luego'], ['recPaso', 'ya lo hice', 'hecho'], ['recGuardado', 'sí, así está bien', 'bien'], ['recGuardado', 'bórralo', 'borrar'], ['recBorrado', 'deshacer', 'deshacer'], ['enviar', 'espera', 'esperar'], ['enviar', 'envíalo', 'ya'], ['llamada', 'sí', 'contestar'], ['apagar', 'solo la pantalla', 'bloquear'], ['msAudio', 'qué hora es', null], ['msAudio', '', null], ['nada', 'sí', null]]) assert.strictEqual(e(k, t), a, `${k}: «${t}»`);
  assert.strictEqual(e('aySigue', 'si no me dices nada llamo a andres', O.ayuda.di.sigue({ nombre: 'Marta', siguiente: 'Andrés' })), null, 'la voz de Nexa no se contesta sola'); assert.strictEqual(e('msAudio', '¿deseas escucharlo? sí', O.mensajes.di.audio()), 'si');
  for (const k in O.conversa.PREGUNTAN) assert.ok(O.conversa.PREGUNTAN[k].di.length <= 34, k);
});
prueba('lámina 9: solo la frase entera, con la edad, acepta; la negación va primero y nadie acepta por la persona', () => {
  const e = O.terminos.entiende, ok = ['Tengo 18 años o más y acepto los Términos y la Privacidad', 'Sí, tengo dieciocho años o más y acepto los términos y la privacidad.', 'nexa tengo 18 años o mas y acepto los terminos y la privacidad', 'Acepto los Términos y la Privacidad y tengo 18 años o más'];
  for (const t of ok) assert.strictEqual(e(t), 'acepto', t);
  for (const t of ['sí', 'ok', 'dale', 'acepto', 'acepto los términos', 'Sí, acepto los términos y la privacidad', 'tengo 18 años', 'acepto los términos y la privacidad y tengo 18', 'di tengo 18 años o más y acepto los términos y la privacidad', 'tengo 18 años o más y acepto los términos y la privacidad, qué pasa', '']) assert.ok(e(t) !== 'acepto', t);
  for (const t of ['no acepto', 'ahora no', 'después', 'todavía no', 'no tengo 18 años o más y acepto los términos y la privacidad', 'cancela']) assert.strictEqual(e(t), 'no', t);
  for (const t of ['Nexa, acepta por mí', 'toca acepto', 'acéptalos tú']) assert.strictEqual(e(t), 'tuya', t);
  assert.strictEqual(e('léemelo'), 'leer');
});

(async () => {
  console.log('Órbita · geometría y reglas');
  for (const [n, f] of pruebas) { try { await f(); bien++; console.log('  ✓ ' + n); } catch (e) { mal++; console.log(`  ✗ ${n}\n    ${e.message}`); } }
  console.log(`\n${bien} bien, ${mal} mal`); process.exit(mal ? 1 : 0);
})();
