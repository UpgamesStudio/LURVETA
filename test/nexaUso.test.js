/**
 * «Tu uso de Nexa» se dice en porcentaje y con la hora en que se renueva, nunca en mensajes (decisión del dueño, 26 dic 2026).
 * Falla si un número de mensajes del cupo nuevo vuelve a salir en los planes, los avisos, lo que Nexa sabe de sí misma, la web o los
 * Términos. Los números de adentro (modulos/nexus/bolsa.js) y los campos viejos para la app 0.6 no se muestran. Sin red ni base de datos.
 * Lo que recibe la IA y las rutas de verdad se miran en test/nexaSalida.test.js. Uso: node test/nexaUso.test.js
 */
'use strict';
Object.assign(process.env, { NEXA_BOLSA: '1', NEXA_PUBLICA: '1', NEXA_CREACIONES: '1', NEXA_CREACIONES_PLANES: '1' });
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const B = require('../modulos/nexus/bolsa'), D = require('../modulos/derechos'), P = require('../modulos/nexus/planApp'), T = require('../rutas/tienda');
let bien = 0, mal = 0; const nota = (ok, que, dato) => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${que}`); if (!ok && dato !== undefined) console.log('     ', String(typeof dato === 'string' ? dato : JSON.stringify(dato)).slice(0, 700)); };
const HORA = 3600e3, DIA = 24 * HORA, LUNES = Date.UTC(2026, 11, 28, 5);   // lunes 28 de diciembre de 2026, 0:00 en Colombia
// «55 mensajes», «unos 1.200 usos», «330 cada 3 h», «40 mensajes por semana», «mensajes típicos»
const NUM = /\b(?:55|110|330|350|700|1[.,]?200)\s+(?:mensajes|usos|preguntas|respuestas)|\b(?:55|110|330)\s+cada 3 h|\b\d+\s+(?:mensajes|usos)[^.»"'`<\n]{0,40}(?:cada 3 horas|por semana|a la semana)|mensajes? típic|mensaje y medio|medio mensaje/i;

(async () => {
    console.log('\nEl porcentaje');
    const repo = B.repoMemoria(); let t = LUNES + 4 * DIA + 13 * HORA + 20 * 60e3; B.usar({ repo, ahora: () => t });   // viernes, 1:20 p. m.
    const gratis = {}, premium = { planHasta: new Date(t + 20 * DIA) }, kV = () => Math.floor((t - 5 * HORA) / (3 * HORA)), kS = () => Math.floor((t - 4 * DIA - 5 * HORA) / (7 * DIA));
    const con = async (u, v, s, cuenta = gratis, m = 0) => { const e = await repo.lee(u); await repo.pon(u, e?.rev, { r: [], v: { k: kV(), p: v, a: 0, m }, s: { k: kS(), p: s, a: 0, m } }); return B.publico(await B.estado(u, cuenta)); };
    let x = await con('a', 1650, 1650); nota(x.queda === 70 && x.primero.id === '3h' && x.primero.queda === 70 && +x.primero.reinicio === LUNES + 4 * DIA + 15 * HORA, 'queda 70 % de estas 3 horas y se renueva a las 3', x);
    nota(/^Te queda 70 % de tu uso de Nexa de estas 3 horas\. Se renueva hoy a las 3:00 p/.test(B.frase(x)), 'y así se lo dice', B.frase(x));
    x = await con('a', 0, 31500); nota(x.primero.id === 'semana' && x.queda === 10 && /de esta semana\. Se renueva el lunes a las 12:00/.test(B.frase(x)), 'si la semana se acaba antes, esa es la que cuenta', B.frase(x));
    x = await con('a', 1100, 17500); nota(x.primero.id === '3h' && x.queda === 80, 'la semana va en 50 %, pero alcanza para más: manda la de 3 horas', x);
    x = await con('a', 5499, 5499); nota(x.queda === 1 && x.primero.id === '3h', 'nunca 0 % si todavía queda algo', x); x = await con('a', 1, 1); nota(x.queda === 99, 'ni 100 % si ya gastó', x);
    x = await con('a', 5500, 5500); nota(x.queda === 0 && /^Se acabó tu uso de Nexa de estas 3 horas\. Se renueva hoy/.test(B.frase(x)), 'y 0 % solo cuando no queda nada', B.frase(x));
    x = await con('a', 5500, 35000); nota(x.primero.id === 'semana', 'con los dos llenos, el que tarda más en volver', x);
    nota(x.limites.every(l => Object.keys(l).join() === 'id,nombre,queda,reinicio') && Object.keys(x.primero).join() === 'id,queda,reinicio' && x.limites.every(l => l.queda >= 0 && l.queda <= 100), 'lo que sale del servidor no trae cuántos mensajes', x);
    await B.empezar(); t += 60e3; process.env.NEXA_BOLSA_DESDE = new Date(t).toISOString(); x = await con('p', 11000, 11000, premium, 10); delete process.env.NEXA_BOLSA_DESDE;
    if (x.conserva) nota(x.queda === 80 && x.primero.id === '3h', 'quien ya había pagado y gastó lo nuevo ve lo que todavía conserva', x);
    nota(B.cuando(LUNES + 5 * DIA, t).startsWith('mañana a las 12:00') && B.cuando(LUNES + 4 * DIA + 18 * HORA, t).startsWith('hoy a las 6:00') && B.cuando(LUNES + 7 * DIA + 13 * HORA, t).startsWith('el lunes a la 1:00'), 'hoy, mañana o el día, en hora de Colombia');

    console.log('\nLa pregunta');
    const SI = ['¿Cuánto me queda de mi uso de Nexa?', 'cuánto uso me queda', '¿Cuántos mensajes me quedan?', 'cuántos mensajes me quedan hoy', 'nexa, cuánto cupo me queda', '¿Cuándo se renueva mi uso de Nexa?', 'qué porcentaje me queda', 'cuánto me queda de nexa', 'a qué hora se renueva mi cupo', 'cómo va mi uso de nexa'];
    const NO = ['cuánto me queda de batería', 'cuánto me queda', 'cuántos mensajes me quedan por leer', 'cuántos mensajes tengo de Laura', 'cuándo se renueva mi cédula', 'cuánto tiempo me queda', 'qué trae premium', 'cuánto cupo me queda en la tarjeta', 'cuántos mensajes tengo en WhatsApp', 'cuándo vuelve mi mamá'];
    nota(SI.every(B.pregunta), 'reconoce cuando preguntan por su uso', SI.filter(q => !B.pregunta(q)).join(' · ')); nota(!NO.some(B.pregunta), 'y no se mete en lo que es otra cosa', NO.filter(B.pregunta).join(' · '));

    console.log('\nLos textos');
    const plan = { gratis: 'Uso de Nexa para conversar. Se renueva cada 3 horas, con límite semanal', premium: 'El doble de uso de Nexa cada 3 horas, con límite semanal', avanzado: '6 veces el uso de Gratis cada 3 horas, con límite semanal' };
    const F = P.publico({}).funciones, web = D.nexaPremiumPublico(); nota(Object.entries(plan).every(([k, v]) => B.renglon(k) === v && web.textos[k] === v && F.find(f => f.id === 'uso_' + k && f.plan === k)?.nombre === v), 'los tres renglones, iguales en la app y en la web', web);
    nota(JSON.stringify(web.veces) === JSON.stringify({ gratis: { ventana: 1, semana: 1 }, premium: { ventana: 2, semana: 2 }, avanzado: { ventana: 6, semana: 3.4 } }), 'cuántas veces el uso de Gratis: 1, 2 y 6 cada 3 horas; 1, 2 y 3,4 por semana', web.veces);
    const sabe = require('../modulos/nexus/conocimiento').conocimiento({ config: { MIN_WITHDRAWAL: 10, CPM_VALUE: 1, AUTHOR_PERCENTAGE: 1 }, LINKS_PERMITIDOS: [] }), sube = await B.alSubir('a', gratis);
    const dichos = { planes: F.map(f => f.nombre).join('\n'), catálogo: JSON.stringify(web), beneficios: T.beneficios().join('\n'), ...Object.fromEntries(Object.entries(sabe).map(([k, v]) => ['Nexa sabe: ' + k, v])), 'al subir de plan': JSON.stringify(sube), avisos: ['gratis', 'premium', 'avanzado'].map(p => D.nexaPremiumTexto(p)).join('\n') };
    for (const [k, v] of Object.entries(dichos)) if (NUM.test(v)) nota(false, k, NUM.exec(v)[0]); nota(!Object.values(dichos).some(v => NUM.test(v)), 'planes, avisos y lo que Nexa sabe: ningún número de mensajes'); nota(/te quedará el \d+ % de la semana/.test(sube.premium), 'al subir de plan también va en porcentaje', sube);

    console.log('\nLa web, los avisos y los Términos');
    const RAIZ = path.join(__dirname, '..'), lee = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
    // Lo que se ve: sin comentarios. bolsa.js y .env.example guardan los números a propósito
    const archivos = execFileSync('git', ['-C', RAIZ, 'ls-files', 'public', 'rutas', 'modulos', 'admin', 'index.js', 'login.html', 'index.html'], { encoding: 'utf8' }).split('\n').filter(f => /\.(?:js|html)$/.test(f) && !/\.min\.|terminos|modulos\/creaciones\/armado/.test(f) && f !== 'modulos/nexus/bolsa.js' && fs.existsSync(path.join(RAIZ, f)));
    const limpio = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
    const hallados = archivos.flatMap(f => limpio(lee(f)).split('\n').filter(l => NUM.test(l)).map(l => `${f}: ${NUM.exec(l)[0]}`));
    nota(archivos.length > 200 && !hallados.length, `${archivos.length} archivos sin números de mensajes del cupo nuevo`, hallados.join(' · '));
    nota(!archivos.filter(f => /^public\//.test(f)).some(f => /deMensajes|nexaPremium\.(?:gratis|avanzado)\.|nexa\.(?:gratis|avanzado)\.cada3h/.test(lee(f))), 'la web no pinta los números de adentro');
    const te = lee('public/terminos_condiciones.html'), vivo = te.slice(te.indexOf('</details>'));   // antes del cierre están las novedades de versiones viejas
    nota(!NUM.test(vivo) && !/50 mensajes/.test(vivo) && /<td>Avanzado<\/td><td>6 veces<\/td><td>unas 3,4 veces<\/td>/.test(vivo) && vivo.includes('Quien ya tenía un plan conserva las condiciones con que lo compró, si le convienen más, hasta que venza.'), 'los Términos hablan de veces el uso de Gratis', NUM.exec(vivo)?.[0]);
    console.log(`\nEl uso en porcentaje: ${bien} bien, ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
