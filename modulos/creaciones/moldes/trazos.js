'use strict';
// Con esto se escriben los moldes: cada pieza en su sitio exacto (x a la derecha, y desde el suelo, z hacia el frente).
const xyz = (a = [0, 0, 0]) => ({ x: a[0] || 0, y: a[1] || 0, z: a[2] || 0 }), r3 = n => Math.round(n * 1000) / 1000;
const caja = (ancho, alto, fondo, redondeo = 0) => ({ tipo: 'caja', ancho, alto, fondo, redondeo });
const hueca = (ancho, alto, fondo, pared, abierta = 'arriba') => ({ tipo: 'caja_hueca', ancho, alto, fondo, pared, abierta });
const cil = (diametro, alto, diametro_arriba = diametro) => ({ tipo: 'cilindro', diametro, diametro_arriba, alto });
const tubo = (diametro, hueco, alto) => ({ tipo: 'tubo', diametro, hueco, alto });
const esf = (diametro, mitad = false) => ({ tipo: 'esfera', diametro, mitad });
const aro = (diametro, grosor) => ({ tipo: 'aro', diametro, grosor });
const torno = p => ({ tipo: 'torno', perfil: p.map(([radio, altura]) => ({ radio, altura })) });
const placa = (c, grosor, agujeros = []) => ({ tipo: 'placa', contorno: c.map(([x, y]) => ({ x: r3(x), y: r3(y) })), agujeros: agujeros.map(([x, y, diametro]) => ({ x, y, diametro })), grosor });
const varilla = (p, grosor) => ({ tipo: 'varilla', puntos: p.map(xyz), grosor });
const circulo = (veces, radio) => ({ modo: 'circulo', veces, radio }), fila = (veces, ...p) => ({ modo: 'fila', veces, paso: xyz(p) }), espejo = (eje = 'x') => ({ modo: 'espejo', eje });
/** P('id', 'Nombre', 'para qué', forma, [x, y, z], 'material', '#color', { eje, giro, rep }): y es la altura de la parte de abajo. */
const P = (id, nombre, para_que, forma, en, material, color, { eje = forma.tipo === 'placa' ? 'z' : 'y', giro, rep = null } = {}) => ({ id, nombre, para_que, forma, eje, giro: xyz(giro), junto_a: null, cara: 'arriba', mover: xyz(en), repetir: rep, material, color });
/** Una varilla que ya trae sus puntos en el sitio donde va. */
const V = (id, nombre, para_que, puntos, grosor, material, color, o = {}) => { const k = i => puntos.map(p => p[i]), m = i => (Math.min(...k(i)) + Math.max(...k(i))) / 2; return P(id, nombre, para_que, varilla(puntos, grosor), [m(0), Math.min(...k(1)) - (Math.max(...k(0)) - Math.min(...k(0)) + Math.max(...k(2)) - Math.min(...k(2)) > 1e-6 ? grosor / 2 : 0), m(2)], material, color, o); };
const M = (nombre, descripcion, unidad, piezas, supuse = []) => ({ nombre, descripcion, unidad, supuse, piezas });
/** Contornos: estrella, engranaje, redondo, corazón, ala. */
const estrella = (n, R, r) => Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R; return [q * Math.cos(a), q * Math.sin(a)]; });
const dientes = (n, R, h) => Array.from({ length: n }, (_, i) => [[-.32, R], [-.18, R + h], [.18, R + h], [.32, R]].map(([d, q]) => { const a = (i + d) * 2 * Math.PI / n; return [q * Math.cos(a), q * Math.sin(a)]; })).flat();
const redondo = (rx, ry, n = 36) => Array.from({ length: n }, (_, i) => [rx * Math.cos(i * 2 * Math.PI / n), ry * Math.sin(i * 2 * Math.PI / n)]);
module.exports = { xyz, caja, hueca, cil, tubo, esf, aro, torno, placa, varilla, circulo, fila, espejo, P, V, M, estrella, dientes, redondo };
