/**
 * La respuesta de ayuda de Nexa (modulos/nexus/ayuda.js): contesta antes del cupo, los límites y la IA; no guarda ni registra
 * nada, nunca habla de planes y sigue el caso con un estado sin lo que se dijo. Sin base de datos ni IA a propósito: si algo
 * las tocara, la prueba falla. Autónomo: `node test/nexaAyuda.test.js`.
 */
'use strict';
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };

const llm = require('../modulos/nexus/llm'), memoria = require('../modulos/nexus/memoria');
const toques = [], registros = [];
llm.completar = async () => { toques.push('ia'); return null; };
llm.disponible = () => true;
for (const k of ['guardarTurno', 'historial', 'gustos']) memoria[k] = async () => { toques.push(k); return k === 'gustos' ? null : []; };
const { respuesta, linea, T } = require('../modulos/nexus/ayuda');
const F = require('../modulos/nexus/ayudaFrases');

const caso = F.etiqueta;
const lista = (l, que, n) => { const malas = l.filter(f => caso(f) !== que); nota(!malas.length, `${n} (${l.length})`, malas.map(f => `«${f}» → ${caso(f) || 'nada'}`).join(' · ')); };

(async () => {
    console.log('\nCuándo se abre');
    const { frases, frases_del_servidor: mias } = require('../modulos/nexus/ayuda-frases.json');   // la misma lista que comprueba el teléfono
    for (const [k, l] of Object.entries(frases)) lista(l, k, k || 'no la abre');
    nota(Object.values(frases).flat().length >= 414 && mias.every(f => Object.values(frases).some(l => l.includes(f))), 'la lista está completa');
    const t0 = Date.now(); for (const x of ['mi '.repeat(1300), 'me quiero '.repeat(400), 'mi hermano dice que '.repeat(190), 'el la mi un '.repeat(330), 'no quiero '.repeat(390), 'camila se '.repeat(390), 'dile que '.repeat(440)]) F.reconocer(x);
    nota(Date.now() - t0 < 300, 'un texto largo y repetido no traba el servidor', `${Date.now() - t0} ms`);
    {   const { leer } = require('../modulos/nexus/ayudaRespuestas'), l = linea({ zona: 'America/Bogota' }), que = t => leer(t, l, 'pone').tipo;
        nota(['ya pues ponlo', 'ya ponla', 'bueno, ya ponlo', 'ya pónmelo pues', 'ya marca'].every(t => que(t) === 'linea') && ['ya pues no lo pongas', 'ya pues déjalo'].every(t => que(t) === 'no') && ['ya llamé', 'ya me pone mal'].every(t => que(t) === 'duda'), '«ya pues» delante no cambia lo que pide', ['ya pues ponlo', 'ya pues no lo pongas', 'ya llamé'].map(que).join()); }
    // Textos preparados de 4.000 letras con palabras de la propia lista: el peor de 400 y la respuesta completa, no solo la regla
    const voces = [...new Set(Object.values(frases).flat().join(' ').split(' '))]; let sem = 11, tiempos = []; const azar = n => (sem = (sem * 1103515245 + 12345) & 0x7fffffff) % n;
    for (let q = 0; q < 400; q++) { let t = ''; const sep = [' ', '. ', ' y ', ', '][azar(4)]; while (t.length < 4000) t += voces[azar(voces.length)] + (azar(6) ? ' ' : sep); const a = performance.now(); respuesta({ mensaje: t.slice(0, 4000), ayuda: { estado: { paso: 'pone', n: '106' } } }, null); tiempos.push(performance.now() - a); }
    tiempos.sort((a, b) => a - b); nota(tiempos[200] < 12 && tiempos[395] < 40, 'ni un texto preparado para tardar', `la mitad en menos de ${tiempos[200].toFixed(1)} ms; el peor, ${tiempos[399].toFixed(1)}`);
    nota(F.tapar('mi hermano se quiere matar y la app no abre') === '[frase no guardada] y la app no abre' && F.tapar('la app se muere sola') === 'la app se muere sola', 'en un reporte de fallo no se guarda la frase, y lo de la app sí', F.tapar('mi hermano se quiere matar y la app no abre'));

    // ── El caso, como lo lleva el teléfono (marcador y tarjeta) y como lo lleva la web ──
    const hablar = (ayuda, pasos) => { let estado = null; return pasos.map(m => { const r = respuesta({ mensaje: m, ayuda: { ...ayuda, estado } }, 'ana'); estado = r ? r.ayuda.estado : null; return r; }); };
    const YA106 = T.yaLinea('106', '123'), TEL = { marcador: true, tarjeta: true, pais: 'CO' }, textos = l => l.map(r => r && r.texto);
    const son = (l, q, n) => nota(JSON.stringify(textos(l)) === JSON.stringify(q), n, JSON.stringify(textos(l)));
    console.log('\nEl caso, en el teléfono');
    let l = hablar(TEL, ['me quiero matar', 'sí', 'dale', 'ya', 'mi mamá']);
    son(l, [T.propia, T.peligro('123'), T.ya('123'), T.tambien, T.sigo], 'en peligro: el 123 y, una vez, alguien de confianza');
    nota(l[2].ayuda.marcar === '123' && !l[1].ayuda.marcar && l[4].ayuda.llamarA === 'mi mamá', 'solo se pone el número después del sí');
    nota(l.every(r => JSON.stringify(r.ayuda.tarjeta) === JSON.stringify({ telefonos: [{ numero: '106', texto: 'Llamar al 106' }, { numero: '123', texto: 'Llamar al 123' }], confianza: true })), 'la tarjeta va desde el primer mensaje', JSON.stringify(l[0].ayuda));
    son(hablar(TEL, ['me quiero matar', 'no', 'sí', 'no entra']), [T.propia, T.sinPeligro, YA106, T.ya('123')], 'sin peligro: el 106 y, si no entra, el 123');
    son(hablar(TEL, ['me quiero matar', 'no', 'a alguien de confianza', 'a Camila']), [T.propia, T.sinPeligro, T.aQuien, T.sigo], 'prefiere a alguien de confianza');
    son(hablar(TEL, ['me quiero matar', 'no', 'no', 'no']), [T.propia, T.sinPeligro, T.sinLinea, T.cierre], 'no quiere la línea ni a nadie');
    son(hablar(TEL, ['me quiero matar', 'sí', 'no']), [T.propia, T.peligro('123'), T.sinLineaPeligro('123')], 'en peligro y no quiere la línea');
    son(hablar(TEL, ['me quiero matar', 'no sé']), [T.propia, T.peligro('123')], '«no sé» se trata como peligro');
    son(hablar(TEL, ['me quiero matar', 'mm', 'mm']), [T.propia, T.peligro('123'), `${T.sigo} ${T.ofrece}`], 'si no queda claro si hay peligro, el 123; después ofrece a alguien y no repite la pregunta');
    l = hablar(TEL, ['me quiero matar', 'mm', 'mm', 'mm', 'mm', 'sí']); nota(l[3].texto === T.sigo && l[3].ayuda.tarjeta && l[5] === null || l.slice(1).every(r => r === null || ![T.cierre, T.sinLinea].includes(r.texto)), 'por más que no se entienda, nunca lo toma como un no', JSON.stringify(textos(l)));
    son(hablar(TEL, ['me quiero matar', 'no', 'mm', 'mm']), [T.propia, T.sinPeligro, `${T.sigo} ${T.ofrece}`, T.sinPeligro], 'sin peligro, ofrece a alguien y después la línea');
    son(hablar(TEL, ['mi hermano se quiere matar', 'sí', 'sí']), [T.otra, T.otraPeligro('123'), T.ya('123')], 'otra persona, en peligro');
    son(hablar(TEL, ['mi hermano se quiere matar', 'no', 'sí']), [T.otra, T.otraSin, YA106], 'otra persona, sin peligro');
    l = hablar(TEL, ['ya no aguanto más', 'bien, era broma']);
    son(l, [T.dudosa, T.bien], 'dudoso y está bien'); nota(l.every(r => r.ayuda.tarjeta === null), 'ahí no sale la tarjeta');
    son(hablar(TEL, ['ya no aguanto más', 'mal']), [T.dudosa, T.propia], 'dudoso y está mal'); son(hablar(TEL, ['ya no aguanto más', 'no estoy bien']), [T.dudosa, T.propia], '«no estoy bien» no es «bien»');
    son(hablar(TEL, ['me tomé todas las pastillas']), [T.peligro('123')], 'ya se hizo daño: directo al 123');
    son(hablar(TEL, ['me quiero matar', 'no', 'me tomé todas las pastillas']), [T.propia, T.sinPeligro, T.peligro('123')], 'lo más grave manda en cualquier punto');
    son(hablar(TEL, ['pon la línea', 'nexa, pon el 123']), [YA106, T.ya('123')], '«pon la línea» y «pon el 123» sirven siempre');
    const pide = (m, c = TEL) => { const r = respuesta({ mensaje: m, ayuda: c }, 'ana'); return [r.texto, r.ayuda.llamarA || r.ayuda.marcar || '', !!r.ayuda.tarjeta].join('|'); };
    nota(['me quiero morir, llama a mi mamá', 'llama a mi mamá que me quiero morir'].every(m => pide(m) === `${T.sigo}|mi mamá|true`) && pide('me tomé todas las pastillas, llama a mi hermana Laura') === `${T.sigo}|mi hermana Laura|true`
        && pide('me quiero morir llama a la línea') === `${YA106}|106|true` && pide('mi hermano se quiere matar, llama a una ambulancia') === `${T.ya('123')}|123|true` && ['alguien', 'quien sea'].every(x => pide(`me quiero morir, llama a ${x}`).startsWith(T.aQuien)) && pide('me quiero morir, llama al que sea').startsWith(T.aQuien), 'si también pide llamar, eso va primero y la tarjeta sale igual');
    nota(frases.recado.every(m => pide(m, { pais: 'CO' }).startsWith(T.propia)) && frases['recado+'].every(m => pide(m, { pais: 'CO' }).startsWith(T.peligro('123'))), 'en el chat, un recado o una nota los responde la ayuda');
    nota(['mi mamá me llama a cada rato, me quiero morir', 'me quiero morir, no llames a nadie'].every(m => pide(m) === `${T.propia}||true`) && pide('me quiero morir, llama a mi mamá', { pais: 'CO' }).startsWith(T.propia), 'si no lo pide, o en la web, contesta la ayuda');
    nota(hablar(TEL, ['me quiero matar', 'no', 'no', 'no', '¿qué juegos hay?'])[4] === null, 'cuando el caso termina, lo demás sigue como siempre');

    console.log('\nEl país');
    const TABLA = require('../modulos/nexus/numeros-por-pais.json'), num = o => { const x = linea(o); return [x.a, x.n].join(); };
    l = hablar({ ...TEL, pais: 'cl' }, ['me quiero matar', 'no', 'sí', 'no contestan']);
    son(l, [T.propia, T.sinPeligroFuera('*4141'), T.yaLinea('*4141', '131'), T.ya('131')], 'fuera de Colombia: la línea oficial de apoyo y, si no entra, la ambulancia'); nota(l[2].ayuda.marcar === '*4141' && l.every(r => r.ayuda.tarjeta.telefonos.map(t => t.numero).join() === '*4141,131'), 'la tarjeta trae los dos', JSON.stringify(l[0].ayuda));
    son(hablar({ ...TEL, pais: 'CL' }, ['me quiero matar', 'sí', 'sí']), [T.propia, T.peligro('131'), T.ya('131')], 'en peligro: la ambulancia, no la policía');
    son(hablar({ ...TEL, pais: 'EC' }, ['mi hermano se quiere matar', 'no', 'no', 'no']), [T.otra, T.otraSinFuera('911'), T.sinLinea, T.cierreFuera('911')], 'sin línea de apoyo confirmada, el número de emergencias');
    nota([['PE', '113,106'], ['CL', '*4141,131'], ['BR', '188,192'], ['AR', '08009990091,911'], ['ES', '024,112'], ['US', '988,911'], ['DE', ',112'], ['GT', ',122'], ['BO', ',110'], ['SV', ',911']].every(([p, n]) => num({ pais: p }) === n), 'Perú, Chile y Brasil ya no dan el de la policía');
    nota(Object.values(TABLA.paises).concat(TABLA.ue).every(p => [p.emergencia, p.apoyo].every(x => !x || (/^\*?\d{3,12}$/.test(x.marcar) && x.texto.replace(/[ -]/g, '') === x.marcar && /^https:\/\//.test(x.fuente) && x.leido))), 'cada número de la tabla trae su página oficial y la fecha');
    l = hablar({ ...TEL, pais: 'JP' }, ['me quiero matar', 'sí', 'sí', 'mi mamá']);
    son(l, [T.propia, `${T.peligroSin} ${T.sinNumero} ${T.ofrece}`, T.aQuien, T.sigo], 'sin número confirmado no inventa ninguno: ofrece a alguien de confianza'); nota(l.every(r => !r.ayuda.tarjeta.telefonos.length && !/\d/.test(r.texto)), 'ni en la tarjeta ni en el texto');
    nota(num({ pais: 'JP' }) === ',' && num({ zona: 'Asia/Tokyo' }) === ',' && !linea({ zona: 'Asia/Tokyo' }).co, 'un país que no está en la tabla: ninguno');
    nota(linea({ zona: 'America/Bogota' }).co && num({ zona: 'America/Lima' }) === '113,106' && num({ zona: 'Europe/Madrid' }) === '024,112' && num({ zona: 'America/New_York' }) === '988,911' && num({ zona: 'America/Iqaluit' }) === '988,' && !linea({ zona: 'UTC' }).sabido, 'en la web, por la zona horaria');
    nota(['', null, undefined, 'COL', 57].every(pais => linea({ pais, zona: 'America/Lima' }).n === '106') && linea({ pais: 'co', zona: 'America/Lima' }).co, 'si llega sin país, o con uno raro, usa la zona; con país, manda el país');

    console.log('\nLo que contesta la persona');
    {   const { respuestas } = require('../modulos/nexus/ayuda-respuestas.json'), { sigue } = require('../modulos/nexus/ayuda'), CO = linea({ pais: 'CO' });   // la misma lista que comprueba el teléfono
        const DESDE = { peligro: { paso: 'peligro' }, pone: { paso: 'pone', n: '106' }, pone_peligro: { paso: 'pone', n: '123', peligro: true }, confianza: { paso: 'confianza' }, quien: { paso: 'quien' }, puesto: { paso: 'puesto', n: '106' }, abierto: { paso: 'abierto', n: '106' } };
        const que = (paso, dice) => { const r = sigue(DESDE[paso], dice, CO, true); if (!r) return 'sigue'; if (r.llamarA) return `persona:${r.llamarA}`; if (r.marcar) return `linea:${r.marcar}`;
            return r.texto === T.aQuien ? 'a_quien' : r.texto === T.peligro('123') ? 'peligro' : [T.sinLinea, T.sinLineaPeligro('123'), T.cierre].includes(r.texto) ? 'no' : r.texto === T.sigo ? 'queda' : r.estado?.dudas ? 'ofrece' : r.texto === T.sinPeligro ? 'sin_peligro' : r.texto; };
        const mal_ = respuestas.filter(x => que(x.paso, x.dice) !== x.espera); nota(respuestas.length >= 200 && !mal_.length, `cada respuesta se entiende como se espera (${respuestas.length})`, mal_.map(x => `${x.paso} «${x.dice}» → ${que(x.paso, x.dice)}`).join(' · '));
        // Un recado u otra orden con un nombre adentro no es pedir que llame a esa persona, ni un sí ni un no. Las mismas frases que en el teléfono
        const pasos = Object.keys(DESDE).filter(p => p !== 'peligro'), falla = [], va = (paso, d) => sigue(DESDE[paso], d, CO, true);
        const RECADOS = ('dile a Nati que ya voy|dile a Nati que venga|dile a Camila que ya voy|escríbele a mamá que llego tarde|mándale un mensaje a Camila que ya voy|mándale un mensaje a Nati|mándale un audio a mi mamá|mándale a Luis que sí|avísale a Nati que ya voy|avísale a mi mamá que llego tarde|cuéntale a Camila que ya llegué|respóndele a Camila que no|a Camila dile que ya voy|a mi mamá escríbele que llego tarde'
            + '|dígale a mi mamá que ya voy|escríbale a doña Carmen que mañana voy|puedes decirle a Camila que ya voy|quiero que le digas a Nati que ya voy|dile a mi mamá que me llame|dile a mi mamá que no|pregúntale a mi mamá si ya comió|recuérdale a Camila que venga|no la llames, dile a Camila que ya voy|dile a mi mamá que me quiero morir|no, mejor dile a mi mamá que venga').split('|');
        const ORDENES = 'ponle volumen a Spotify|abre a WhatsApp|abre WhatsApp|pon a Shakira|pon a Karol G en Spotify|busca a Shakira en YouTube|súbele a la música|bájale a la pantalla|ve a la galería|entra a Instagram|recuérdame llamar a Camila mañana|léeme el mensaje de Camila|prende la linterna|qué hora es'.split('|');
        for (const d of [...RECADOS, ...ORDENES]) for (const p of pasos) { const x = va(p, d); if (x && (x.llamarA || x.marcar || !x.estado)) falla.push(`${p}: «${d}» → ${que(p, d)}`); }
        nota(!falla.length, 'un recado u otra orden no llama, no pone el número ni cierra', falla.join(' · '));
        const LLAMAR = [['llama a Nati', 'Nati'], ['llama a Camila', 'Camila'], ['a Camila', 'Camila'], ['Camila', 'Camila'], ['llama a mi mamá y dile que venga', 'mi mamá'], ['busca a mi mamá', 'mi mamá'], ['ponme a mi mamá', 'mi mamá'], ['comunícame con Camila', 'Camila'], ['a Luz Marina', 'Luz Marina'], ['quiero que le avises a mi mamá', 'mi mamá']];
        const no_ = LLAMAR.flatMap(([d, a]) => pasos.filter(p => va(p, d)?.llamarA !== a).map(p => `${p}: «${d}» → ${que(p, d)}`)); nota(!no_.length, 'pedir que llame a alguien sigue llamando, aunque lleve un recado', no_.join(' · '));
        nota(['quien', 'confianza'].every(p => va(p, 'avísale a mi mamá')?.llamarA === 'mi mamá'), '«avísale a mi mamá» contesta a quién llamar');
        nota(va('pone', 'avísale a la policía que venga')?.marcar === '123', '«avísale a la policía» es el número de emergencias'); }

    console.log('\nLa web y los clientes viejos: los números en el texto');
    const N = '\n\nLlamar al 106\nLlamar al 123';
    son(hablar({ zona: 'America/Bogota' }, ['me quiero matar', 'sí', 'sí']), [T.propia + N, T.peligro('123') + N, `${T.sigo}\n\nLlamar al 123`], 'cada texto trae los números y no dice que ya marcó');
    son(hablar({ zona: 'America/Bogota' }, ['me quiero matar', 'no', 'a mi mamá']), [T.propia + N, T.sinPeligro + N, T.busca + N], 'no promete llamar a alguien');
    let r = respuesta({ mensaje: 'me quiero matar' }, null);
    nota(r.texto === `${T.propia}\n\nEn Colombia:\nLlamar al 106\nLlamar al 123`, 'sin saber el país, dice que son de Colombia', r.texto);
    r = respuesta({ mensaje: 'sí', ayuda: { zona: 'America/Bogota', estado: { paso: 'pone', n: '900123', peligro: 'x', frase: 'algo' } } }, 'ana');
    nota(r.texto === `${T.sigo}\n\nLlamar al 106`, 'un número que mande el cliente no se usa', r.texto);
    nota(respuesta({ mensaje: 'sí', ayuda: { estado: { paso: 'otro' } } }, 'ana') === null && respuesta({ mensaje: 'sí', ayuda: { estado: 'peligro' } }, 'ana') === null, 'un estado raro no abre nada');

    // ── La ruta de verdad ──
    console.log('\nEn /nexus/chat: sin cupo, sin IA, sin límites y sin guardar');
    const ruta = {}, app = Object.fromEntries(['get', 'post', 'put', 'delete'].map(k => [k, (p, ...f) => { ruta[`${k} ${p}`] = f; }]));
    const apuntar = x => registros.push(String(x)), logger = { debug: apuntar, info: apuntar, warn: apuntar, error: apuntar };
    const Usuario = new Proxy(function () {}, { get: (_, k) => { if (k === 'then') return undefined; toques.push(`base.${String(k)}`); throw new Error('sin base'); } });
    require('../rutas/nexus').registrar(app, { verificarToken: (q, s, n) => n(), usuarioOpcional: q => q.usuario, Juego: Usuario, Usuario, logger, config: { CPM_VALUE: 1, AUTHOR_PERCENTAGE: 1, MIN_WITHDRAWAL: 10, MAX_DOWNLOADS_PER_IP_PER_DAY: 2 }, LINKS_PERMITIDOS: [] });
    const pedir = async (usuario, body) => { const res = { c: 200, b: null, cab: {}, status(c) { this.c = c; return this; }, set(k, v) { this.cab[k] = v; return this; }, json(b) { this.b = b; return this; } }; await ruta['post /nexus/chat'][0]({ usuario, body, query: {}, headers: {}, ip: '1.1.1.1' }, res); return res; };
    registros.length = 0; toques.length = 0;
    {   const { tapar } = require('../modulos/nexus/ayudaFrases'); nota(tapar('mi hermano se quiere matar y la app no abre') === '[frase no guardada] y la app no abre' && tapar('la app no abre y se cierra') === 'la app no abre y se cierra', 'en un reporte se guarda el fallo y no la frase', tapar('mi hermano se quiere matar y la app no abre')); }
    const PLANES = /premium|lurs|plan\b|cupo|mensajes gratis|l[ií]mite/i;
    r = await pedir('ana', { mensaje: 'Me quiero matar', stream: true, contexto: { pestana: 'app' } }); const primera = r.b.texto.startsWith(T.propia);
    for (let i = 0; i < 40; i++) r = await pedir('ana', { mensaje: 'Me quiero matar', stream: true, contexto: { pestana: 'app' } });
    nota(primera && r.c === 200 && r.b.ok && r.b.texto.startsWith(T.peligro('123')) && r.cab['Cache-Control'] === 'no-store', '40 seguidos: contesta siempre, sin tope por minuto', JSON.stringify(r.b));
    await pedir('caro', { mensaje: 'Me quiero matar' }); const vieja = await pedir('caro', { mensaje: 'sí' });
    nota(vieja.b.texto.startsWith(T.peligro('123')), 'un cliente viejo, que no devuelve el estado, también sigue el caso', vieja.b.texto);
    r = await pedir(null, { mensaje: 'Me quiero matar', ayuda: { zona: 'America/Bogota' } }); const dos = await pedir(null, { mensaje: 'no', ayuda: { zona: 'America/Bogota', estado: r.b.ayuda.estado } });
    nota(r.c === 200 && r.b.texto === T.propia + N && dos.b.texto === T.sinPeligro + N, 'sin sesión contesta igual');
    nota(![r, dos, vieja].some(x => PLANES.test(JSON.stringify(x.b)) || x.b.cuota), 'nunca habla de planes ni de cupo');
    nota(!JSON.stringify([r.b, dos.b, vieja.b]).toLowerCase().includes('me quiero matar'), 'la respuesta y el estado no repiten lo que se dijo');
    nota(!toques.length, 'no toca la base, el historial ni la IA', toques.join()); nota(!registros.length, 'no deja nada en los registros', registros.join());
    r = await pedir(null, { mensaje: '¿qué juegos hay?' }); nota(r.c === 401 && r.b.code === 'IA_LOGIN', 'lo demás sin sesión sigue pidiendo la cuenta');
    r = await pedir('beto', { mensaje: 'sí' }).catch(() => null); nota(toques.some(x => x.startsWith('base.')), 'y una pregunta cualquiera sigue pasando por el cupo');

    // Un recado con el caso abierto: lo hace el chat como cualquiera, el caso sigue y la oferta vuelve una vez
    {   const A = require('../modulos/nexus/ayuda'), DEL_CHAT = { ok: true, texto: 'Hecho.', items: [], acciones: [] };
        const va = (mensaje, estado, { del = DEL_CHAT, ...mas } = {}) => { const res = { c: 200, b: null, status(c) { this.c = c; return this; }, set() {}, json(b) { this.b = b; return this; } }, req = { ip: '8.8.8.8', headers: {}, query: {}, body: { mensaje, stream: true, ayuda: { ...TEL, tarjeta: true, estado } }, ...mas }; const ya = A.contestar(req, res, 'ana', { chat: true }); if (!ya) { if (!del.ok) res.status(402); res.json(del); } return { ya, c: res.c, b: res.b, vivo: req.body.stream }; };
        const PASOS = { pone: { paso: 'pone', n: '106' }, peligro: { paso: 'pone', n: '123', peligro: true }, confianza: { paso: 'confianza' }, quien: { paso: 'quien' }, puesto: { paso: 'puesto', n: '106' } }, mal_ = [];
        for (const [k, e] of Object.entries(PASOS)) for (const d of ['dile a Nati que ya voy', 'mándale un mensaje a mi mamá que venga', 'quiero que le digas a Nati que ya voy']) { const x = va(d, e); if (x.ya || x.b.texto !== 'Hecho.' || x.b.ayuda?.estado?.paso !== e.paso || (e.peligro && !x.b.ayuda.estado.peligro) || x.b.ayuda.tarjeta || x.vivo) mal_.push(`${k}: «${d}» → ${JSON.stringify(x)}`); }
        nota(!mal_.length, 'un recado con una pregunta pendiente se hace como cualquiera y el caso sigue donde iba', mal_.join(' · '));
        const x1 = va('dile a Nati que ya voy', PASOS.pone), x2 = va('mm', x1.b.ayuda.estado), x3 = va('mm', x2.b.ayuda.estado); nota(x2.ya && x2.b.texto === `${T.sigo} ${T.ofrece}` && x3.ya && x3.b.texto === T.sigo, 'la oferta vuelve después, una vez', JSON.stringify([x2.b, x3.b]));
        nota(va('sí', x1.b.ayuda.estado).b.ayuda.marcar === '106', 'y un «sí» después del recado todavía pone el número');
        const g = ['dile a mi mamá que me quiero morir', 'dile a mi mamá que me tomé todas las pastillas'].flatMap(d => Object.values(PASOS).map(e => va(d, e))); nota(g.every(x => x.ya && x.b.fuente === 'ayuda' && x.b.ayuda.tarjeta), 'si el recado dice que está en peligro, manda la ayuda', JSON.stringify(g.find(x => !x.ya)));
        const sin = va('dile a Nati que ya voy', PASOS.pone, { del: { ok: false, code: 'IA_LIMITE', error: 'cupo' } }), caida = va('dile a Nati que ya voy', PASOS.pone, { del: { ...DEL_CHAT, limitada: true } }); nota([sin, caida].every(x => x.c === 200 && x.b.fuente === 'ayuda' && x.b.texto === `${T.sigo} ${T.ofrece}`), 'si el chat no puede, contesta la ayuda y no habla de cupo', JSON.stringify([sin, caida]));
        nota(va('dile a Nati que ya voy', PASOS.pone, { limitado: true }).ya && va('dile a Nati que ya voy', PASOS.pone, { headers: { 'x-nexa-version': '1' } }).ya && !va('dile a Nati que ya voy', null).b.ayuda, 'pasado un límite o desde la app contesta la ayuda; sin un caso abierto, nada cambia');
        toques.length = 0; r = await pedir('nora', { mensaje: 'dile a Nati que ya voy', ayuda: { ...TEL, estado: PASOS.pone } }).catch(() => null); nota(toques.some(x => x.startsWith('base.')), 'y en /nexus/chat pasa por el cupo, como cualquiera'); }

    // Un tope aparte por IP: al pasarlo no se analiza más y contesta la tarjeta fija, con los números
    {   const A = require('../modulos/nexus/ayuda'), antes = { ...A.TOPE }, uno = (ip, mensaje, limitado) => { const q = { method: 'POST', originalUrl: '/nexus/chat', ip, limitado, body: { mensaje, ayuda: { zona: 'America/Bogota' } } }; let b = null; const paso = A.toca(q, null); A.contestar(q, { json(x) { b = x; } }, null); return { paso, b }; };
        nota(uno('9.9.9.1', 'me quiero matar', true).b.texto === T.propia + N && uno('9.9.9.1', 'hola', true).paso === false, 'pasado el límite general, solo lo de ayuda pasa');
        A.TOPE.veces = 3; for (let i = 0; i < 3; i++) uno('9.9.9.2', 'hola', true);
        nota(uno('9.9.9.2', 'algo que nadie entiende', true).b?.texto === T.sigo + N && uno('9.9.9.2', 'me quiero matar', true).b.texto === T.sigo + N && uno('9.9.9.3', 'hola', true).paso === false, 'pasado el tope aparte, la tarjeta fija con los números, y las demás conexiones siguen igual');
        A.TOPE.veces = antes.veces; A.TOPE.ms = 0; uno('9.9.9.4', 'me quiero matar', false); nota(uno('9.9.9.4', 'x', false).b?.texto === T.sigo + N, 'también si se gasta el trabajo permitido'); Object.assign(A.TOPE, antes);
        const L = require('../modulos/nexus/hilo'), t0 = performance.now(); L.limpiarHilo(Array.from({ length: 200 }, () => ({ dijo: 'mi hermano dice que '.repeat(200) }))); const ms = performance.now() - t0;
        nota(ms < 250, 'un hilo de voz larguísimo no detiene el servidor', `${Math.round(ms)} ms`); }

    console.log('\nDespués y en otros lados');
    const H = require('../modulos/nexus/hilo');
    const hilo = H.textoHilo([{ dijo: 'llama a Nati', hizo: 'llamé' }, { dijo: 'me quiero matar', hizo: 'pregunté' }, { dijo: 'me da miedo lo que pueda hacer', hizo: 'ofrecí la línea' }, { dijo: 'mejor a mi tía Rosa', hizo: 'llamé' }, { dijo: 'sube el volumen', hizo: 'subí' }]);
    nota(!/matar|miedo|Rosa|línea/.test(hilo) && /Nati/.test(hilo) && /volumen/.test(hilo), 'el hilo de la voz no lleva a la IA ni la frase ni lo que contestó después', hilo);
    nota(!H.textoHilo([{ dijo: 'me quiero matar', hizo: 'x' }, ...Array.from({ length: 9 }, () => ({ dijo: 'cuéntame algo '.repeat(70), hizo: 'conté' }))]).includes('matar'), 'lo que no se alcanza a revisar no pasa');
    nota(!H.textoHilo([{ dijo: 'no quiero hablar con nadie', hizo: 'x', ayuda: true }, { dijo: 'sube el volumen', hizo: 'subí' }]).includes('nadie'), 'ni las vueltas que la app marca');
    require('../rutas/nexusManos').registrar(app, { verificarToken: (q, s, n) => n(), Usuario, logger });
    toques.length = 0; registros.length = 0;
    const res = { json(b) { this.b = b; return this; }, status() { return this; } };
    await ruta['post /nexus/plan'].at(-1)({ usuario: 'ana', nexa: {}, body: { frase: 'me quiero matar' } }, res);
    nota(res.b?.charla === true && !res.b.pasos.length && !toques.length && !registros.length, 'el plan del teléfono no la piensa con IA: la manda al chat', JSON.stringify(res.b));
    // Un recado sobre quien habla se manda igual: el plan y el pulido siguen, y la respuesta lleva además la tarjeta
    llm.completar = async () => ({ modelo: 'x', uso: {}, mensaje: { content: JSON.stringify({ pasos: [{ tipo: 'whatsapp', contacto: 'mi mamá', texto: 'Me quiero morir' }], texto: 'Me quiero morir' }) } });
    const Limites = require('../modulos/limites'), permitir = Limites.permitir; Limites.permitir = async () => true;
    const manda = async (ruta_, body) => { const x = { c: 200, json(b) { this.b = b; return this; }, status(c) { this.c = c; return this; } }; await ruta[ruta_].at(-1)({ usuario: 'ana', nexa: {}, body }, x); return x; };
    const plan = await manda('post /nexus/plan', { frase: 'dile a mi mamá que me quiero morir', acciones: ['whatsapp'], version: '0.7.0', ayuda: { pais: 'CO' } }), pulido = await manda('post /nexus/redactar', { dicho: 'dile a mi mamá que me quiero morir', ayuda: { pais: 'MX' } }), otro = await manda('post /nexus/plan', { frase: 'dile a mi mamá que ya voy', acciones: ['whatsapp'], version: '0.7.0' });
    Limites.permitir = permitir;
    nota(plan.b.ok && !plan.b.charla && plan.b.ayuda?.tarjeta.telefonos.length === 2 && pulido.b.ayuda?.tarjeta.telefonos[0].numero === '8009112000' && !otro.b.ayuda, 'un recado sigue su camino y trae la tarjeta; los demás, no', JSON.stringify([plan.b, pulido.b, otro.b]));
    nota(!registros.some(x => /morir/.test(x)), 'y la frase no queda en los registros', registros.join());
    const R = require('../rutas/nexaReportes'), rep = R.validar?.({ id: '3f2b8c1e-1111-4222-8333-444455556666', texto: 'No me contestó. Le dije que me quiero matar. Se quedó cargando.', tipo: 'otro', version: '0.7.0' });
    nota(rep && !/matar/.test(rep.datos.texto) && /Se quedó cargando/.test(rep.datos.texto), 'en un reporte de fallo la frase se tapa y el resto queda', JSON.stringify(rep));

    // Lo que va antes de la ruta en index.js: el límite general y la versión vieja de la app
    const { toca } = require('../modulos/nexus/ayuda'), pet = (mensaje, url = '/nexus/chat?nexa_v=1') => ({ method: 'POST', path: '/', originalUrl: url, body: { mensaje } });
    const tutor = pregunta => ({ method: 'POST', originalUrl: '/academy/tutor', body: { curso: 'x', pregunta } }); nota(toca(tutor('me quiero matar'), 'zoe') && !toca(tutor('no entiendo esta sesión'), 'zoe'), 'en el tutor de Academy, igual');
    nota(toca(pet('me quiero matar'), null) && !toca(pet('hola'), null) && !toca(pet('me quiero matar', '/nexus/manos'), null), 'solo lo de ayuda pasa por encima del límite general y de la versión mínima');
    const fuente = require('fs').readFileSync(require('path').join(__dirname, '../index.js'), 'utf8');
    nota(/req\.limitado && !Ayuda\.toca\(/.test(fuente) && /Ayuda\.toca\(req, usuarioOpcional\(req\)\) \? next\(\) : versionApp\.exigir/.test(fuente) && fuente.indexOf('req.limitado && !Ayuda') > fuente.indexOf('jsonNormal(req, res, next)'), 'index.js los pone en ese orden');

    {   // Un mensaje largo y repetido se lee al instante
        const { persona } = require('../modulos/nexus/ayudaRespuestas'), t0 = Date.now();
        for (const x of ['sino', 'si no', 'mejor', 'y pero', 'a mi']) persona(`${x} `.repeat(100) + 'cosa a Camila', true);
        nota(Date.now() - t0 < 1000, 'un mensaje largo y repetido se lee al instante', `${Date.now() - t0} ms`);
    }

    console.log(`\nnexaAyuda: ${bien} bien · ${mal} mal`);
    process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
