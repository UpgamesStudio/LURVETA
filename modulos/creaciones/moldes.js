/**
 * creaciones/moldes.js — Modelos 3D bien hechos de los que parte Nexa. En la prueba real (26 dic 2026) la IA sola armó bien 2 de 7:
 * inventar en el aire una bicicleta de 40 piezas no le sale. Con un molde solo dice qué cambiar (colores, medidas, qué quitar o agregar)
 * y lo aplica el código. Corregir un modelo que ya existe va por el mismo camino: lo demás queda idéntico.
 */
'use strict';
const path = require('node:path'), { ESQUEMA3D, MATERIALES } = require('./nucleo/esquema-3d');
const llano = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
// Palabra con la que se pide → molde. `no`: se parece pero es otra cosa. `libre`: se puede estirar de un solo lado (una mesa más larga)
const LISTA = {
    mesita: [/mesit[ao] de noche|mesa de noche|nochero|buro/, null, true], escritorio: [/escritorio/, null, true], mesa: [/mesas?|mesita|comedor/, /mesas? de (?:ping|billar|dibujo|noche|planchar)/, true], silla: [/sillas?/, /silla de (?:ruedas|montar|bebe|carro|playa|oficina|barbero)|sillas? (?:gamer|mecedora|giratoria|plegable)/, true],
    cama: [/camas?/, /cama (?:elastica|cuna)|camarote/, true], estante: [/bibliotecas?|estantes?|estanterias?|librer[oa]s?|repisas?/, null, true], sofa: [/sofas?|sillon(?:es)?|sala de estar|mueble de sala/, null, true], taza: [/tazas?|pocillos?|mug/, null], botella: [/botellas?|termo/, null], jarron: [/floreros?|jarron(?:es)?|ramo de flores/, null],
    matera: [/materas?|macetas?/, null], lampara: [/lamparas?/, /lampara de (?:techo|pie|araña|lava)/], soporte: [/(?:soporte|base|atril|porta) ?(?:para |de |pal? )?(?:el |mi )?(?:celular|telefono|movil)|portacelular/, null, true], parlante: [/parlantes?|altavoz|altavoces|bafle/, null], celular: [/celular(?:es)?|telefono|smartphone|movil/, /telefono (?:antiguo|fijo|publico|de disco)/], portatil: [/portatil|laptop|computador(?:a)?|notebook/, /computador(?:a)? de (?:mesa|escritorio)|torre/], televisor: [/televisor(?:es)?|television|tele/, /antiguo/, true],
    bici: [/bicicletas?|bicis?|cicla/, /estatica/], carro: [/carros?|automovil(?:es)?|autos?|coches?/, /de (?:mercado|bebe|carreras|formula|bomberos|golf)|carro ?tanque/], moto: [/motos?|motocicletas?/, /acuatica|sierra|triciclo/], bus: [/bus(?:es)?|autobus|colectivo|buseta/, null], avion: [/avion(?:es)?|aeroplano/, /papel|avioneta/], barco: [/veleros?|barcos?/, /papel|carga|crucero|vapor|pesquero|pirata/], cohete: [/cohetes?|nave espacial/, /pirotecnic|polvora|agua|transbordador/],
    motor: [/motor(?:es)? electricos?|motor(?:cito)? de (?:juguete|ventilador|corriente)|motor(?:cito)?/, /gasolina|diesel|combustion|carro|moto\b|avion|cilindros|piston/], engranaje: [/engranajes?|piñon(?:es)?/, null], reloj: [/reloj(?:es)?/, /pared|arena|sol|bolsillo|cuco|digital|torre/], robot: [/robots?|robotic[oa]/, /brazo/], caja_organizadora: [/caja (?:organizadora|con (?:tapa|divisiones)|para guardar|de herramientas|de tornillos)|organizador/, null, true],
    sistema_solar: [/sistema solar|(?:los|ocho) planetas/, null], tierra: [/capas de la tierra|tierra por (?:dentro|capas)|interior de la tierra|(?:el )?planeta tierra/, null], celula: [/celulas?/, /vegetal|solar|nerviosa|bacteria/], atomo: [/atomos?/, null], agua: [/molecula(?: de(?:l)?)? (?:agua|h2o)|h2o/, null], adn: [/adn|dna|doble helice/, null], corazon: [/corazon(?:es)?/, /amor|colgar|dije|san valentin|chocolate|llavero|regalo/], volcan: [/volcan(?:es)?/, null],
    perro: [/perr(?:o|a|it[oa])s?|cachorr[oa]/, /caliente|casa/], gato: [/gat(?:o|a|it[oa])s?/, /hidraulico/], pez: [/pez|peces|pescad(?:o|ito)/, /globo|espada|martillo/], casa: [/casas?|casitas?|vivienda/, /pisos|muñecas|arbol/], castillo: [/castillos?/, /arena|inflable/], puente: [/puentes?/, /arco|piedra|madera/], piramide: [/piramides?/, /egipto|egipcia|keops|giza|triang|cuadrangular|regular|geometric/], arbol: [/arbol(?:es)?/, /navidad|genealogico|bonsai|palma/],
    camion: [/camion(?:es)?|tractomula|furgon/, /volqueta|mezclador|bomberos|basura|grua|cisterna|tanque|monstruo/], tractor: [/tractor(?:es)?/, null], tren: [/tren(?:es)?|locomotora/, /bala|metro|engranajes|aterrizaje|electrico|delantero|trasero/], helicoptero: [/helicopteros?/, null],
    helado: [/helados?|cono de helado/, /paleta|vaso|carro|copa/], torta: [/tortas?|pastel(?:es)?|ponque/, /matrimonio|boda|bodas|pollo|grafic[ao]/], hamburguesa: [/hamburguesas?/, null], pizza: [/pizzas?/, null], manzana: [/manzanas?/, /casas|barrio|urbana/],
    diente: [/dientes?|muelas?/, /leon|ajo|engranaje|sierra/], ojo: [/ojos?|globo ocular/, /cerradura|agua/], cerebro: [/cerebros?/, null], pulmones: [/pulmon(?:es)?|sistema respiratorio/, null], celula_vegetal: [/celulas? (?:de (?:la |una )?planta|vegetal(?:es)?)/, null], cuerpos: [/(?:cuerpos|figuras|solidos) geometric[oa]s/, null],
    microscopio: [/microscopios?/, /electronico/], telescopio: [/telescopios?/, /hubble|espacial|james/], balanza: [/balanzas?/, /digital|bascula/], martillo: [/martillos?/, /neumatico|pez|tiburon/], tornillo: [/tornillos?|tuercas?/, /caja|destornillador/], llave: [/llaves?/, /llavero|inglesa|tubo|agua|paso|bristol|mecanico/], candado: [/candados?/, null],
    caballo: [/caballos?|yeguas?|potros?/, /mar|ajedrez|carrusel|fuerza/], vaca: [/vacas?/, null], pajaro: [/pajar(?:o|it[oa])s?|aves?|azulejo/, /casa|jaula|nido|carpintero/], conejo: [/conej(?:o|a|it[oa])s?/, null], dinosaurio: [/dinosaurios?|braquiosaurio|diplodocus/, /rex|tiranosaurio|triceratops|velociraptor|estegosaurio|volador/], mariposa: [/mariposas?/, null],
    flor: [/flor(?:es)?|girasol(?:es)?|margaritas?/, /ramo|rosa|tulipan|orquidea|partes/], arbol_navidad: [/(?:arbol(?:es)?|pinos?|arbolito) (?:de |pa(?:ra)? )?(?:la )?navidad|arbol navideño|arbolito navideño/, null], gafas: [/gafas|lentes|anteojos/, /contacto|bucear|realidad|camara/], audifonos: [/audifonos?|auriculares|cascos de musica/, /inalambricos chiquitos|de boton|airpods/], camara: [/camaras?(?: de fotos| fotografica)?/, /seguridad|aire|video|web|magmatica/], zapato: [/tenis|zapatos?|zapatillas?/, /mesa|raqueta|cancha|pelota|tacon|ballet/],
    edificio: [/edificios?|rascacielos|torre de apartamentos/, null], faro: [/faros?/, /carro|moto|delantero/], semaforo: [/semaforos?/, null], columpio: [/columpios?/, null], molino: [/molinos?(?: de viento)?/, /cafe|maiz|carne|agua|eolic/], luna: [/(?:la )?luna/, /fases|media|menguante|creciente|eclipse/], dado: [/dados?/, /veinte|ocho|doce/], nevera: [/neveras?|refrigerador(?:a)?|frigorifico/, /icopor|portatil|playa/], ventilador: [/ventilador(?:es)?|abanico electrico/, /techo|computador|procesador/], puerta: [/puertas?/, /garaje|vidrio|corrediza|reja/],
    guitarra: [/guitarras?/, /electrica/], balon: [/balon(?:es)?|pelotas?/, /baloncesto|basquet|tenis|beisbol|voleibol|playa|rugby|americano/], trofeo: [/trofeos?|copa (?:de campeon|del mundial|dorada)/, null], anillo: [/anillos?|sortijas?/, /saturno/],
};
const CLAVES = Object.keys(LISTA); let hechos;
const uno = k => { if (!LISTA[k]) return null; hechos = hechos || { ...require('./moldes/hechos-1'), ...require('./moldes/hechos-2'), ...require('./moldes/hechos-3'), ...require('./moldes/hechos-4') }; return JSON.parse(JSON.stringify(hechos[k] ? hechos[k]() : require(path.join(__dirname, 'moldes', `base-${k}.json`)))); };
/** El molde de lo que se pidió: gana lo primero que se nombra («una lámpara para el escritorio» es una lámpara). null si no hay. */
function elegir(pedido) {
    const t = llano(pedido); let mejor = null;
    for (const k of CLAVES) { const [si, no] = LISTA[k], m = new RegExp(`(?:^| )(?:${si.source})(?= |$)`).exec(t); if (!m || no && no.test(t)) continue; const en = m.index + (m[0][0] === ' ' ? 1 : 0); if (!mejor || en < mejor.en || en === mejor.en && m[0].trim().length > mejor.largo) mejor = { k, en, largo: m[0].trim().length }; }
    return mejor && mejor.k;
}

const N = { type: ['number', 'null'] }, T = { type: 'string' }, TN = { type: ['string', 'null'] }, obj = p => ({ type: 'object', additionalProperties: false, required: Object.keys(p), properties: p }), lista = items => ({ type: 'array', items });
const PIEZA = ESQUEMA3D.properties.piezas.items, MAT = { type: ['string', 'null'], enum: [...MATERIALES, null] };
const AJUSTE = obj({ sirve: { type: 'boolean' }, nombre: T, descripcion: T, medidas: obj({ ancho: N, alto: N, fondo: N }), colores: lista(obj({ de: T, a: T })), piezas: lista(obj({ id: T, color: TN, material: MAT, tamano: N, veces: { type: ['integer', 'null'] } })), quitar: lista(T), agregar: lista(PIEZA), supuse: lista(T), voz: T });
const ELEGIR = obj({ molde: { type: ['string', 'null'], enum: [...CLAVES, null] } });
let rev; const armar = j => (rev = rev || require('./armado/revisor3d.cjs')).armar(j);
const corto = n => +(+n).toPrecision(3), lados = j => { const t = armar(j).total; return { x: t.max.x - t.min.x, y: t.max.y - t.min.y, z: t.max.z - t.min.z }; };
/** Lo que la IA necesita ver del molde, sin las medidas de cada punto: gasta la décima parte. */
function resumen(j) {
    const m = armar(j), s = lados(j), porColor = {}; for (const p of j.piezas) (porColor[p.color] = porColor[p.color] || []).push(p.nombre);
    return [`${j.nombre}: ${j.descripcion}`, `Mide ${corto(s.x)} de ancho (x), ${corto(s.y)} de alto (y) y ${corto(s.z)} de fondo (z), en ${j.unidad}.`, 'Colores:', ...Object.entries(porColor).map(([c, l]) => `${c}: ${l.slice(0, 7).join(', ')}${l.length > 7 ? ` y ${l.length - 7} más` : ''}`), 'Piezas (id · nombre · material · cuántas · medidas):', ...j.piezas.map((p, i) => `${p.id} · ${p.nombre} · ${p.material} · ${m.piezas[i]?.veces || 1}${p.repetir ? ' en ' + p.repetir.modo : ''} · ${(m.piezas[i]?.medidas || []).map(([a, v]) => `${a} ${corto(v)}`).join(', ')}`)].join('\n');
}

// Cada forma se estira por dentro; un cilindro no puede volverse óvalo, así que su diámetro crece con el lado que menos crece
const EJES = { y: { y: 'y', a: 'x', b: 'z' }, x: { y: 'x', a: 'y', b: 'z' }, z: { y: 'z', a: 'x', b: 'y' } };
function estira(p, k) {
    const f = p.forma, g = p.giro || {}, igual = k.x === k.y && k.y === k.z, torcida = !igual && [g.x, g.y, g.z].some(v => Math.abs((v || 0) % 180) > .01), med = Math.min(k.x, k.y, k.z), G = ['x', 'y', 'z'].filter(q => Math.abs((g[q] || 0) % 180) > .01), K = torcida ? { x: med, y: med, z: med, ...(G.length === 1 ? { [G[0]]: k[G[0]] } : {}) } : k,   // inclinada sobre un solo eje, a lo largo de ese eje sí se estira
        e = EJES[p.eje] || EJES.y, n = K[e.y], d = Math.min(K[e.a], K[e.b]), por = (q, v) => { if (typeof f[q] === 'number') f[q] *= v; };
    if (/^caja/.test(f.tipo)) { por('ancho', K.x); por('alto', K.y); por('fondo', K.z); por('redondeo', Math.min(K.x, K.y, K.z)); por('pared', Math.min(K.x, K.y, K.z)); }
    else if (['cilindro', 'tubo'].includes(f.tipo)) { por('alto', n); por('diametro', d); por('diametro_arriba', d); por('hueco', d); }
    else if (f.tipo === 'torno') f.perfil = f.perfil.map(q => ({ radio: q.radio * d, altura: q.altura * n }));
    else if (f.tipo === 'varilla') { f.puntos = f.puntos.map(q => ({ x: q.x * K.x, y: q.y * K.y, z: q.z * K.z })); por('grosor', med); }
    else if (f.tipo === 'placa') { const a = p.eje === 'x' ? K.z : K.x, b = p.eje === 'y' ? K.z : K.y, c = p.eje === 'z' ? K.z : p.eje === 'y' ? K.y : K.x; f.contorno = f.contorno.map(q => ({ x: q.x * a, y: q.y * b })); f.agujeros = (f.agujeros || []).map(q => ({ x: q.x * a, y: q.y * b, diametro: q.diametro * Math.min(a, b) })); por('grosor', c); }
    else { por('diametro', med); por('grosor', med); }
    return p;
}
function escala(j, k) {
    const r = JSON.parse(JSON.stringify(j)); for (const p of r.piezas) { estira(p, k); p.mover = { x: (p.mover?.x || 0) * k.x, y: (p.mover?.y || 0) * k.y, z: (p.mover?.z || 0) * k.z }; const q = p.repetir; if (q?.paso) q.paso = { x: q.paso.x * k.x, y: q.paso.y * k.y, z: q.paso.z * k.z }; if (q?.radio) q.radio *= Math.min(k.x, k.y, k.z); }
    return r;
}
const DETALLE = /^(?:ojos?|pupilas?|nariz|collar|placa|lengua|dientes|luz|luces|farol|vidrio|parabrisas|ventanas?|llantas?|rines|manijas?|botones|boton)(?: |$)/, luz = c => { const n = parseInt(String(c).slice(1), 16); return .3 * (n >> 16) + .59 * (n >> 8 & 255) + .11 * (n & 255); };
const malas = j => armar(j).avisos.filter(a => /^(suelta|pieza sin)/.test(a)).length, COLOR = /^#[0-9a-f]{6}$/i;
/** Lleva el modelo a las medidas pedidas. Si solo dijo una y la cosa no se estira (un carro), crece todo parejo. */
function medir(j, med, libre, vez = 1) {
    const s = lados(j), k = {}; for (const [q, e] of [['ancho', 'x'], ['alto', 'y'], ['fondo', 'z']]) { const v = +med?.[q]; if (v > 0 && s[e] > 0 && v / s[e] > .001 && v / s[e] < 1000 && Math.abs(v / s[e] - 1) > .005) k[e] = v / s[e]; }
    const v = Object.values(k); if (!v.length) return j; const pareja = Math.cbrt((k.x || v[0]) * (k.y || v[0]) * (k.z || v[0])), T1 = escala(j, { x: pareja, y: pareja, z: pareja });
    if (v.length === 1 && !libre || v.length === 3 && Math.max(...v) / Math.min(...v) < 1.03) return T1;
    const t = escala(j, { x: k.x || 1, y: k.y || 1, z: k.z || 1 }); if (malas(t) > malas(j)) return T1;
    return vez < 4 && libre ? medir(t, med, libre, vez + 1) : t;
}
/** Aplica lo que pidió la IA. Un cambio que no se entiende o que daña el modelo no se hace, y queda en `no`. */
function ajustar(base, a, { libre = false } = {}) {
    let j = JSON.parse(JSON.stringify(base)); const no = [], hay = id => j.piezas.find(p => p.id === id), antes = malas(j);
    const mapa = new Map((a.colores || []).filter(c => COLOR.test(c.a) && COLOR.test(c.de)).map(c => [c.de.toLowerCase(), c.a])); const grande = j.piezas.map(p => { const m = armar({ ...j, piezas: [p] }).piezas[0]?.medidas || []; return [m.reduce((t, [, v]) => t * v, 1), p]; }).sort((x, y) => y[0] - x[0])[0]?.[1], cuerpo = grande && mapa.get(String(grande.color).toLowerCase());
    // «un perro negro»: la IA manda todos los colores al negro y se pierden los ojos y el collar. Los detalles se quedan como estaban
    for (const p of j.piezas) { const a2 = mapa.get(String(p.color).toLowerCase()); if (a2 && !(a2 === cuerpo && p !== grande && DETALLE.test(llano(p.nombre)))) p.color = a2; }
    for (const c of a.piezas || []) {
        const p = hay(c.id); if (!p) { no.push(c.id); continue; } if (COLOR.test(c.color)) p.color = c.color; if (MATERIALES.includes(c.material)) p.material = c.material;
        if (c.tamano > .1 && c.tamano < 10 && c.tamano !== 1) { const q = JSON.stringify(p), m = malas(j); estira(p, { x: c.tamano, y: c.tamano, z: c.tamano }); if (malas(j) > m) { Object.assign(p, JSON.parse(q)); no.push(p.nombre); } }
        if (c.veces > 0 && c.veces <= 60 && p.repetir?.veces && c.veces !== p.repetir.veces) { const q = p.repetir, n = q.veces; q.veces = c.veces; if (q.modo === 'fila') { const f = c.veces > 1 ? (n - 1) / (c.veces - 1) : 1, esta = c.veces > n; if (esta && f > 0) q.paso = { x: q.paso.x * f, y: q.paso.y * f, z: q.paso.z * f }; } }
    }
    const fuera = new Set((a.quitar || []).filter(id => hay(id))); if (fuera.size && fuera.size < j.piezas.length - 1) {
        // Lo que se apoyaba en una pieza quitada conserva su sitio solo si no dependía de ella
        const q = { ...j, piezas: j.piezas.filter(p => !fuera.has(p.id) && !(p.junto_a && fuera.has(p.junto_a))) }; if (malas(q) > antes) no.push(...[...fuera].map(id => hay(id).nombre)); if (q.piezas.length > 1) j = q;
    }
    { const f = grande && j.piezas.find(p => p.id === grande.id); if (f && luz(f.color) < 70) for (const p of j.piezas) if (/^ojos?(?: |$)/.test(llano(p.nombre)) && luz(p.color) < 90) p.color = '#e0a030'; }   // en un animal oscuro los ojos se tienen que ver
    // Si dijo una medida, lo que no nombró se queda como estaba («una mesa de dos metros» no crece de fondo)
    const med = a.medidas || {}, dijo = ['ancho', 'alto', 'fondo'].filter(q => +med[q] > 0), s0 = dijo.length && libre ? lados(base) : null;
    j = medir(j, s0 ? { ancho: +med.ancho > 0 ? med.ancho : s0.x, alto: +med.alto > 0 ? med.alto : s0.y, fondo: +med.fondo > 0 ? med.fondo : s0.z } : med, libre);
    for (const p of (a.agregar || []).slice(0, 12)) { if (!p?.id || !p.forma) continue; const id = hay(p.id) ? p.id + '_n' : p.id; if (p.junto_a && !hay(p.junto_a)) { no.push(p.nombre); continue; } const q = { ...j, piezas: [...j.piezas, { ...p, id }] }; j = q; }
    for (const q of ['nombre', 'descripcion', 'voz']) if (String(a[q] || '').trim()) j[q] = String(a[q]).trim();
    j.supuse = [...new Set([...(a.supuse || []).filter(Boolean).slice(0, 3), ...(base.supuse || []).filter(s => /escala|ampliada|modelo de Bohr|cáscara/.test(s))])];
    return { json: j, no };
}
const libre = k => !!LISTA[k]?.[2];
module.exports = { elegir, uno, resumen, ajustar, escala, medir, malas, libre, CLAVES, AJUSTE, ELEGIR };
