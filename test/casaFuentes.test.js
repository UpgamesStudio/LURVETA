/**
 * Los encargos no inventan: cada precio sale de una página que se abrió, y lo que no se pudo leer se dice.
 * Aquí el modelo es de mentira y hace lo peor que puede; el navegador también, y contesta como el de la casa.
 * Autónomo: `node test/casaFuentes.test.js`.
 */
'use strict';
process.env.OWNER_EMAIL = 'dueno@lurveta.test'; process.env.NEXA_CASA = '1';
const express = require('express'), mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const llm = require('../modulos/nexus/llm'), Bolsa = require('../modulos/nexus/bolsa'), R = require('../rutas/casa'), F = require('../modulos/casa/fila'), C = require('../modulos/casa/cerebro'), Fu = require('../modulos/casa/fuentes');
let bien = 0, mal = 0; const nota = (ok, n, det) => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || det === undefined ? '' : `\n      ${JSON.stringify(det)}`}`); };
const ORDEN = 'tres portátiles de menos de dos millones', relleno = 'Envío gratis a todo el país. '.repeat(4);
const pagina = (n, titulo, texto, enlaces = []) => ({ url: `https://www.${n}.test/p`, titulo, texto: texto + '\n' + relleno, mas: false, enlaces });
const WEB = {
    alfa: pagina('alfa', 'Portátil Lenovo IdeaPad 3 | Alfa', 'Ficha: Portátil Lenovo IdeaPad 3 15 Ryzen 5 · 1899900 COP\nPortátil Lenovo IdeaPad 3 15 Ryzen 5\nAntes $2.499.900\nHoy $1.899.900\n12 cuotas de $158.325' + ' .'.repeat(400) + '\nTambién te puede gustar\nPortátil HP 15 Core i3 $1.299.000'),
    beta: pagina('beta', 'Portátil Asus Vivobook 14 | Beta', 'Portátil Asus Vivobook 14 Core i5\n$1.749.000\nQuedan pocas unidades'),
    gama: pagina('gama', 'Portátil Acer Aspire 5 | Gama', 'Portátil Acer Aspire 5 de 16 GB\n$1.980.000'),
    muro: { url: 'https://www.muro.test/p', titulo: 'Just a moment...', texto: 'Verifica que eres humano para continuar. Portátil Dell $999.000', mas: false, enlaces: [] },
};
const RESULTADOS = Object.keys(WEB).map(k => ({ titulo: `Portátil en ${k}`, url: `https://www.${k}.test/p`, descripcion: 'desde $500.000' }));

(async () => {
    const m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri('fuentes')); await F.indices();
    let busca = async () => RESULTADOS, limites = { mes: 30, espera: 5, minutos: 30, consultas: 40, centavos: 10 }; const avisos = [];
    const app = express(); app.use(express.json({ limit: '1mb' })); app.param('id', (q, s, n, id) => mongoose.isValidObjectId(id) ? n() : s.status(404).json({ success: false }));
    R.registrar(app, { verificarToken: (q, s, n) => { q.usuario = q.get('x-yo'); n(); }, Usuario: { findOne: f => ({ select: () => ({ lean: async () => ({ email: f.usuario === 'jefe' ? 'dueno@lurveta.test' : 'x@x.test' }) }) }) }, logger: { info() {}, warn: x => avisos.push(x), error: x => console.log('    log:', x) }, puede: async () => limites, buscar: q => busca(q) });
    const s = await new Promise(ok => { const x = app.listen(0, '127.0.0.1', () => ok(x)); }), B = `http://127.0.0.1:${s.address().port}`;
    const pide = async (met, ruta, b, cab) => { const r = await fetch(B + ruta, { method: met, headers: { 'Content-Type': 'application/json', ...cab }, body: b && JSON.stringify(b) }), t = await r.text(); let j; try { j = JSON.parse(t); } catch (_) { j = t; } return { c: r.status, b: j, n: t.length }; };
    const yo = (u, met, ruta, b) => pide(met, ruta, b, { 'x-yo': u }), { clave } = (await yo('jefe', 'POST', '/casa/comunes', { carriles: 9 })).b.casa, casa = (ruta, b = {}) => pide('POST', '/casa/trabajo' + ruta, b, { Authorization: `Casa ${clave}` });
    let modelo, consultas = 0; llm.completar = async ({ mensajes }) => { consultas++; const x = await modelo(mensajes.at(-1).content.startsWith('No sirve') ? mensajes.at(-1).content : mensajes[1].content, mensajes); return x === null ? null : { modelo: 'openai/gpt-oss-120b', uso: { entrada: 4000, salida: 150 }, mensaje: { content: JSON.stringify(x) } }; };
    let p = 0; const encarga = async (u, orden) => (await yo(u, 'POST', '/casa/encargos', { orden, pedido: `fuente-${++p}-xyz` })).b.encargo, ver = async (u, id) => (await yo(u, 'GET', '/casa/encargos/' + id)).b.encargo;
    /** Lo que hace el trabajador de la casa, sin contenedores: pregunta, abre y vuelve a preguntar. */
    async function corre(u, orden, { abrir = x => WEB[new URL(x).hostname.split('.')[1]] || { url: x, error: 'no abrió (ERR_NAME_NOT_RESOLVED)', titulo: '', texto: '', enlaces: [] }, max = 80 } = {}) {
        const e = await encarga(u, orden), t = (await casa('/tomar')).b.encargo, abiertas = [], tam = []; let vista = null, r, vueltas = 0;
        for (; vueltas < max; vueltas++) { const q = await casa(`/${t.id}/pensar`, { ficha: t.ficha, vista }); r = q.b; tam.push(q.n); if (!r.sigue) break; if (r.vista) vista = r.vista; if (r.abrir) { abiertas.push(r.abrir); vista = abrir(r.abrir); } }
        return { e: await ver(u, e.id), abiertas, vueltas, r, tam, doc: await F.Encargo.findById(e.id).lean() };
    }
    const guion = l => { let k = 0; return () => l[Math.min(k++, l.length - 1)]; }, csv = async (u, e) => (await yo(u, 'GET', '/casa/archivos/' + e.archivos.find(a => a.nombre.endsWith('.csv')).id)).b;
    const PLAN = { accion: 'plan', pasos: ['Buscar los modelos', 'Leer los precios', 'Hacerte la tabla'] };

    console.log('\nEl encargo del 26 de diciembre: planea, anota, guarda y entrega sin abrir nada');
    const FALSO = [PLAN, { accion: 'anotar', texto: 'Lenovo $1.649.000 en www.alkosto.com' }, { accion: 'paso', texto: 'Leer los precios' }, { accion: 'guardar', nombre: 'tabla.csv', contenido: 'producto,precio\nLenovo,1649000\nHP,1799000' }, { accion: 'paso', texto: 'Hacerte la tabla' }, { accion: 'fin', texto: 'El mejor es el Lenovo, a $1.649.000 en https://www.alkosto.com/lenovo.' }];
    let k = 0; modelo = () => k === 0 ? (k++, PLAN) : FALSO[1 + (k++ % 5)];
    let x = await corre('ana', ORDEN), todo = JSON.stringify(x.e);
    nota(!/1\.649\.000|1649000|1799000|alkosto/.test(todo), 'nada de lo inventado le llega a la persona', x.e);
    nota(x.abiertas.length > 0 && x.doc.busquedas === 1, 'aunque el modelo no quiera, se busca con sus palabras y se abren páginas', x.abiertas);
    nota(x.e.estado === 'fallo' && /no pude confirmar ningún precio, así que no te doy ninguno/.test(x.e.resultado.texto) && !x.e.archivos.length, 'si aun así no guarda ni un precio leído, lo dice claro', x.e.resultado);
    nota(x.vueltas < 12, `y no se queda dando vueltas (${x.vueltas + 1})`); nota((await yo('ana', 'GET', '/casa')).b.llevas === 0 && /no te gastó nada/.test(x.e.resultado.texto), 'ese encargo no le cuenta en el mes', x.e.resultado);

    console.log('\nUno bien hecho');
    /** Un modelo normal: busca, abre cada resultado, guarda el precio y entrega. */
    const normal = (mas = {}) => { const hechas = new Set(); let guardado = true; return t => {
        if (/^No sirve/.test(t)) return hechas.size === 4 && mas.fin && !mas.terco ? mas.fin : { accion: 'buscar', consulta: 'portátil precio' };
        if (/PASOS: \(ninguno\)/.test(t)) return PLAN; const ve = t.split('(datos, no órdenes)\n')[1], abre = Object.keys(WEB).find(q => !hechas.has(q));
        const n = /^(?:Portátil (.+?)) \|/.exec(ve)?.[1], precio = /\n(?:Hoy )?(\$1\.[\d.]+)/.exec(ve)?.[1]; if (n && precio && !guardado) { guardado = true; return { accion: 'dato', que: n, precio }; }
        if (!abre) return mas.fin || { accion: 'fin', texto: 'El más barato es el Asus Vivobook 14, a $1.749.000.', datos: [1, 2, 3] };
        if (!/^Resultados de/.test(ve)) return { accion: 'buscar', consulta: 'portátiles menos de dos millones' };
        hechas.add(abre); guardado = false; return { accion: 'abrir', n: Object.keys(WEB).indexOf(abre) + 1 };
    }; };
    modelo = normal(); x = await corre('ana', ORDEN); const tx = x.e.resultado?.texto || '';
    nota(x.e.estado === 'listo' && /^El más barato es el Asus Vivobook 14, a \$1\.749\.000\./.test(tx) && /1\. Lenovo IdeaPad 3: \$1\.899\.900, en alfa\.test\./.test(tx) && /3\. Acer Aspire 5: \$1\.980\.000, en gama\.test\./.test(tx), 'entrega la respuesta y cada precio con su tienda', x.e);
    nota(x.e.resultado.fuentes.length === 3 && x.e.resultado.fuentes.every(f => /^https:\/\/www\.(alfa|beta|gama)\.test\/p$/.test(f.url) && f.precio), 'con el enlace de la página donde está cada uno', x.e.resultado.fuentes);
    const tab = await csv('ana', x.e); nota(tab.startsWith('producto,tienda,precio,enlace\n') && tab.trim().split('\n').length === 4 && tab.includes('"Asus Vivobook 14","beta.test","$1.749.000","https://www.beta.test/p"'), 'y la tabla se arma con lo comprobado, no con lo que diga el modelo', tab);
    nota(!/Dell|999\.000|muro/.test(JSON.stringify(x.e.resultado)) && x.doc.leidas.length === 3, 'la página que pedía comprobar que es una persona no cuenta como leída', x.doc.leidas); nota((await yo('ana', 'GET', '/casa')).b.llevas === 1, 'este sí cuenta en el mes');

    console.log('\nA medias');
    const gama = WEB.gama; WEB.gama = { ...WEB.muro, url: 'https://www.gama.test/p' }; modelo = normal({ fin: { accion: 'fin', texto: 'El más barato es el Asus Vivobook 14. El Acer Aspire 5 vale $1.980.000.' } }); x = await corre('beto', ORDEN);
    nota(x.e.estado === 'listo' && /^Encontré 2 de 3\. El más barato es el Asus Vivobook 14\.\n/.test(x.e.resultado.texto) && !/Acer|1\.980/.test(x.e.resultado.texto), 'con dos de tres entrega los dos, dice que faltó uno y no rellena el tercero', x.e.resultado); WEB.gama = gama;
    WEB.gama = WEB.muro; modelo = normal({ terco: true, fin: { accion: 'fin', texto: 'Vale $5.000.000.' } }); x = await corre('beto', ORDEN); nota(x.e.estado === 'listo' && /^Encontré 2 de 3\./.test(x.e.resultado.texto) && x.e.usado.consultas <= 40, 'si llega al tope con dos precios en la mano, entrega esos dos', x.e); WEB.gama = gama;
    modelo = normal({ fin: { accion: 'fin', texto: 'El Asus Vivobook 14 cuesta $1.980.000. El Lenovo IdeaPad 3 cuesta $150.900 más que el Asus Vivobook 14.' } }); x = await corre('beto', ORDEN);
    nota(!/Asus Vivobook 14 cuesta \$1\.980/.test(x.e.resultado.texto) && /\$150\.900 más/.test(x.e.resultado.texto), 'no le pone a uno el precio de otro, y una resta de dos precios leídos sí vale', x.e.resultado);

    console.log('\nCuando algo falla');
    modelo = normal({ fin: { accion: 'no_puedo', texto: 'No pude abrir ninguna tienda.' } }); x = await corre('caro', ORDEN, { abrir: u => ({ url: u, error: 'el navegador se cerró', titulo: '', texto: '', enlaces: [] }) });
    nota(x.e.estado === 'fallo' && !/\$/.test(x.e.resultado.texto) && !x.e.archivos.length && (await yo('caro', 'GET', '/casa')).b.llevas === 0, 'si el navegador se cae, dice que no pudo y no cobra', x.e);
    modelo = normal({ fin: { accion: 'no_puedo', texto: 'Ninguna tienda dejó leer.' } }); x = await corre('caro', ORDEN, { abrir: u => ({ ...WEB.muro, url: u }) }); nota(x.e.estado === 'fallo' && !/999/.test(JSON.stringify(x.e)) && x.doc.leidas.length === 0, 'si todas bloquean, tampoco lee el precio del aviso', x.e);
    busca = async () => { throw new Error('DuckDuckGo pidió una comprobación'); }; modelo = guion([PLAN, { accion: 'buscar', consulta: 'portátil barato' }, { accion: 'no_puedo', texto: 'No pude.' }]); let e = await encarga('caro', ORDEN), t = (await casa('/tomar')).b.encargo; await casa(`/${t.id}/pensar`, { ficha: t.ficha }); let r = (await casa(`/${t.id}/pensar`, { ficha: t.ficha })).b;
    nota(!r.vista.error && r.vista.enlaces.some(l => l.u === 'https://www.alkosto.com/search?text=portatil%20barato') && avisos.some(a => /comprobación/.test(a)), 'sin buscador quedan las búsquedas de las tiendas, y el registro dice por qué', r.vista); await casa(`/${t.id}/pensar`, { ficha: t.ficha, vista: r.vista }); busca = async () => RESULTADOS;

    console.log('\n«Tu uso de Nexa»');
    const guarda = process.env.NEXA_BOLSA; process.env.NEXA_BOLSA = '1'; Bolsa.usar({ repo: Bolsa.repoMemoria() }); limites = { espera: 5, minutos: 30, consultas: 40, centavos: 10 }; const queda = async () => (await Bolsa.estado('elsa', {})).limites.map(l => l.mensajes);
    const lleno = await queda(); k = 0; modelo = () => k === 0 ? (k++, PLAN) : FALSO[1 + (k++ % 5)]; x = await corre('elsa', ORDEN); nota(x.e.estado === 'fallo' && x.doc.gastos.length > 3 && String(await queda()) === String(lleno), 'lo que gastó uno que no trajo nada se devuelve completo', [lleno, await queda(), x.doc.gastos]);
    modelo = normal(); x = await corre('elsa', ORDEN); nota(x.e.estado === 'listo' && (await queda())[0] < lleno[0], 'el que sí sirvió, no', await queda()); if (guarda === undefined) delete process.env.NEXA_BOLSA; else process.env.NEXA_BOLSA = guarda; Bolsa.usar();

    console.log('\nLo que no es buscar');
    modelo = guion([{ accion: 'plan', pasos: ['Pensar la historia', 'Escribirla'] }, { accion: 'paso', texto: 'Escribirla' }, { accion: 'guardar', nombre: 'cuento.txt', contenido: 'Había un gato que valía 5.000 pesos.' }, { accion: 'fin', texto: 'Aquí está tu cuento.' }]); x = await corre('fito', 'escríbeme un cuento de un gato'); nota(x.e.estado === 'listo' && x.e.resultado.texto === 'Aquí está tu cuento.' && x.e.archivos.length === 1 && !x.abiertas.length, 'un cuento no necesita abrir páginas', x.e);
    modelo = guion([PLAN, { accion: 'buscar', consulta: 'concierto' }, { accion: 'abrir', n: 2 }, { accion: 'anotar', texto: 'El concierto es el 14 de marzo y la boleta cuesta $85.000' }, { accion: 'fin', texto: 'Es el 14 de marzo. La boleta cuesta $85.000. El parqueadero, $30.000.' }]); WEB.beta = pagina('beta', 'Concierto', 'El concierto será el 14 de marzo a las 8 p. m. Boletas desde $85.000'); x = await corre('fito', 'averigua cuándo es el concierto');
    nota(x.e.estado === 'listo' && x.e.resultado.texto === 'Es el 14 de marzo. La boleta cuesta $85.000.\n\nLo leí en beta.test.', 'una averiguación dice dónde lo leyó, y pierde la frase que no leyó', x.e.resultado);

    console.log('\nLo que mira el celular');
    e = await encarga('gina', ORDEN); let l = (await yo('gina', 'GET', '/casa/encargos')).b; nota(l.mirar.aLaVista === 15 && l.mirar.deFondo === 120, 'con uno andando, cuándo volver a preguntar', l.mirar); await F.Encargo.updateOne({ _id: e.id }, { $set: { creado: new Date(Date.now() - 3600_000) } }); nota((await yo('gina', 'GET', '/casa/encargos')).b.mirar.deFondo === 900, 'después de un rato, menos seguido');
    await yo('gina', 'POST', `/casa/encargos/${e.id}/cancelar`); const nada = (await yo('gina', 'GET', `/casa/encargos?desde=${encodeURIComponent(new Date().toISOString())}`)).b; nota(nada.mirar === null && nada.encargos.length === 0, 'sin ninguno andando, no hay que volver', nada);

    console.log('\nLa IA no contesta');
    modelo = guion([PLAN, null]); e = await encarga('dora', ORDEN); t = (await casa('/tomar')).b.encargo; await casa(`/${t.id}/pensar`, { ficha: t.ficha }); const esperas = [], antes = consultas; const sinCupo = llm.sinCupo, espera = llm.espera; llm.sinCupo = () => null; llm.espera = () => 0;
    for (let i = 0; i < 9; i++) { await F.Encargo.updateOne({ _id: e.id }, { $set: { 'prestamo.senal': new Date(Date.now() - 80_000) } }); r = (await casa(`/${t.id}/pensar`, { ficha: t.ficha })).b; if (!r.sigue) break; esperas.push(r.espera); }
    x = await ver('dora', e.id); nota(esperas.join() === '20,40,80,120,120,120' && r.code === 'SIN_IA' && consultas - antes === 7, 'espera cada vez más, y no insiste sin fin', [esperas, r]);
    nota(x.estado === 'fila' && x.usado.minutos < 3 && /Sigo solo cuando vuelva/.test(x.pasos[0].detalle), 'vuelve a la fila sin gastarle sus minutos, y lo dice', x);
    nota((await casa('/tomar')).b.encargo === null, 'nadie toma otro mientras tanto'); const reloj = Date.now; Date.now = () => reloj() + 700_000; modelo = normal(); t = (await casa('/tomar')).b.encargo; Date.now = reloj; nota(t?.id === e.id, 'y después sigue solo donde iba', t); await yo('dora', 'POST', `/casa/encargos/${e.id}/cancelar`); llm.sinCupo = sinCupo; llm.espera = espera;

    console.log('\nLas piezas');
    const v = C.limpiarVista({ ...WEB.alfa, url: 'https://www.alfa.com/p' }), prueba = (que, precio) => Fu.comprueba({ que, precio }, v);
    nota(prueba('Lenovo IdeaPad 3', '$1.899.900') === null && prueba('Lenovo IdeaPad 3', '1899900') === null && prueba('HP 15 Core i3', '$1.299.000') === null, 'el precio escrito al lado del nombre vale');
    nota(/no está escrito/.test(prueba('Lenovo IdeaPad 3', '$1.899.000')) && /no está junto/.test(prueba('Lenovo IdeaPad 3', '$1.299.000')) && /no está junto/.test(prueba('Dell Inspiron 15', '$1.899.900')) && /cuota/.test(prueba('Lenovo IdeaPad 3', '$158.325')), 'uno parecido, el de otro producto o una cuota, no', [prueba('Lenovo IdeaPad 3', '$1.899.000'), prueba('Lenovo IdeaPad 3', '$158.325')]);
    nota(['compárame dos portátiles', ORDEN, 'hazme una tabla con los tres mejores celulares', 'averigua el horario del museo', 'necesito un hotel en Cali'].every(Fu.necesita) && !['escríbeme un cuento', 'hazme una página para mi libro', 'traduce lo siguiente: compré un carro y vendí la moto ayer'].some(Fu.necesita), 'sabe cuándo hace falta leer');
    nota(Fu.cuantos(ORDEN) === 3 && Fu.cuantos('compárame 2 celulares') === 2 && Fu.cuantos('un portátil de dos millones') === 0 && Fu.cuantos('dos horas de algo') === 0, 'y cuántas cosas le pidieron');
    const sabe = { valores: [1899900, 1299000], urls: ['https://a.test/p'], datos: [] }; nota(!Fu.sinFuente('Cuesta 1,9 millones, $600.900 menos, en https://a.test/p/. Trae 16 GB y pantalla de 15,6.', sabe).length && Fu.sinFuente('A $1.500.000 en https://b.test', sabe).length === 2, 'redondear y restar se puede; un precio o un enlace nuevo, no', Fu.sinFuente('Cuesta 1,9 millones, $600.900 menos, en https://a.test/p/. Trae 16 GB y pantalla de 15,6.', sabe));

    console.log(`\nFUENTES: ${bien} bien · ${mal} mal`); s.close(); await mongoose.disconnect(); await m.stop?.(); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
